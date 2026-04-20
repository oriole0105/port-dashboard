const express    = require('express');
const { execSync } = require('child_process');
const fs         = require('fs');
const http       = require('http');
const path       = require('path');

const app      = express();
const PORT     = 4090;
const PLATFORM = process.platform; // 'darwin' | 'linux' | 'win32'
const USER_CFG = path.join(__dirname, 'ports.user.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── System process names (OS noise filter) ───────────────────────────────────
const SYSTEM_PROCESSES = {
  darwin: new Set(['ControlCe','rapportd','Antigravi','language_','loginwind',
    'sharingd','AirPlayXP','universala','AirPlayUI','avconferenced',
    'sshd-keygen','corebrightnessd','screensharingd']),
  linux:  new Set(['systemd','dbus-daemon','NetworkManager','avahi-daemon',
    'cupsd','sshd','dockerd','containerd','chronyd','rsyslogd']),
  win32:  new Set(['svchost','System','wininit','services','lsass','smss',
    'csrss','winlogon','spoolsv','WmiPrvSE','SearchIndexer']),
};

// ── Known port labels (built-in) ─────────────────────────────────────────────
// source: 'std' = industry default  |  'user' = your setup  |  'observed' = seen in scan
const PORT_LABELS = {
  3000:  { label: 'Dev Server (Node.js)', source: 'std' },
  3030:  { label: 'Video Studio',         source: 'user' },
  4090:  { label: 'Port Dashboard',       source: 'user' },
  5173:  { label: 'Vite Dev Server',      source: 'observed' },
  7474:  { label: 'Neo4j Browser',        source: 'std' },
  7687:  { label: 'Neo4j Bolt',           source: 'std' },
  8080:  { label: 'HTTP Alt',             source: 'std' },
  8443:  { label: 'HTTPS Alt',            source: 'std' },
  11434: { label: 'Ollama',               source: 'std' },
  11435: { label: 'Ollama (alt)',          source: 'observed' },
  18789: { label: 'Docker Service',       source: 'observed' },
  18790: { label: 'Docker Service',       source: 'observed' },
  6379:  { label: 'Redis',                source: 'std' },
  5432:  { label: 'PostgreSQL',           source: 'std' },
  3306:  { label: 'MySQL',                source: 'std' },
  27017: { label: 'MongoDB',              source: 'std' },
};

function isEphemeral(port) { return port >= 49000; }

// ── User config (ports.user.json) ────────────────────────────────────────────
function loadUserCfg() {
  try { return fs.existsSync(USER_CFG) ? JSON.parse(fs.readFileSync(USER_CFG, 'utf8')) : {}; }
  catch { return {}; }
}
function saveUserCfg(cfg) {
  fs.writeFileSync(USER_CFG, JSON.stringify(cfg, null, 2), 'utf8');
}

// ── Docker enrichment ─────────────────────────────────────────────────────────
// Returns Map<hostPort, { name, image, internalPort, status }>
function buildDockerMap() {
  const map = new Map();
  try {
    const raw = execSync("docker ps --format '{{json .}}' 2>/dev/null", { encoding: 'utf8' });
    for (const line of raw.trim().split('\n')) {
      if (!line.trim()) continue;
      let c; try { c = JSON.parse(line); } catch { continue; }
      if (!c.Ports) continue;
      for (const seg of c.Ports.split(',')) {
        const m = seg.trim().match(/[\d.:]+:(\d+)->(\S+)/);
        if (!m) continue;
        map.set(parseInt(m[1]), {
          name:         c.Names,
          image:        c.Image,
          internalPort: m[2],
          status:       c.Status,
        });
      }
    }
  } catch {}
  return map;
}

// ── Process cmdline (macOS / Linux only, skip docker processes) ───────────────
function getCmdline(pid, command) {
  if (PLATFORM === 'win32' || command === 'com.docke') return null;
  try {
    const full  = execSync(`ps -p ${pid} -o command= 2>/dev/null`, { encoding: 'utf8' }).trim();
    const parts = full.split(/\s+/);
    const exe   = path.basename(parts[0]);
    // Keep up to 2 positional args (skip flags starting with -)
    const args  = parts.slice(1).filter(a => !a.startsWith('-')).slice(0, 2).join(' ');
    const short = args ? `${exe} ${args}` : exe;
    return short.length > 58 ? short.slice(0, 55) + '…' : short;
  } catch { return null; }
}

// ── Port scanner ──────────────────────────────────────────────────────────────
function scanUnix(dockerMap, userCfg) {
  const sysProcs = SYSTEM_PROCESSES[PLATFORM] ?? new Set();
  let raw;
  try { raw = execSync('lsof -iTCP -sTCP:LISTEN -P -n 2>/dev/null', { encoding: 'utf8' }); }
  catch { return new Map(); }

  const seen = new Map();
  for (const line of raw.trim().split('\n').slice(1)) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 9) continue;
    const command = parts[0];
    const pid     = parseInt(parts[1]);
    const user    = parts[2];
    const m = parts.slice(8).join(' ').match(/(\S+):(\d+)\s*\(LISTEN\)/);
    if (!m) continue;
    const port = parseInt(m[2]);
    if (isEphemeral(port) || seen.has(port)) continue;

    seen.set(port, buildEntry({ command, pid, user, port, addr: m[1] || '*',
      isSystem: sysProcs.has(command), dockerMap, userCfg }));
  }
  return seen;
}

function scanWindows(dockerMap, userCfg) {
  const sysProcs = SYSTEM_PROCESSES.win32;
  let raw;
  try {
    const ps = [
      'Get-NetTCPConnection -State Listen',
      '| Select-Object LocalAddress,LocalPort,OwningProcess',
      '| ForEach-Object {',
      '  $n=(Get-Process -Id $_.OwningProcess -EA SilentlyContinue)?.Name ?? "unknown";',
      '  "$($_.LocalAddress)|$($_.LocalPort)|$($_.OwningProcess)|$n"',
      '}',
    ].join(' ');
    raw = execSync(`powershell -NoProfile -Command "${ps}"`, { encoding: 'utf8' });
  } catch { return new Map(); }

  const seen = new Map();
  for (const line of raw.trim().split('\n')) {
    const [addr, portStr, pidStr, command] = line.trim().split('|');
    if (!portStr) continue;
    const port = parseInt(portStr);
    if (isEphemeral(port) || seen.has(port)) continue;
    const cmd = command?.trim() ?? 'unknown';
    seen.set(port, buildEntry({ command: cmd, pid: parseInt(pidStr), user: null,
      port, addr: (addr === '0.0.0.0' || addr === '::') ? '*' : addr,
      isSystem: sysProcs.has(cmd), dockerMap, userCfg }));
  }
  return seen;
}

function buildEntry({ command, pid, user, port, addr, isSystem, dockerMap, userCfg }) {
  const builtIn = PORT_LABELS[port] ?? null;
  const uCfg    = userCfg[String(port)] ?? {};
  const docker  = dockerMap.get(port) ?? null;
  const cmdline = getCmdline(pid, command);
  return {
    command, pid, user, port, addr, isSystem,
    label:       uCfg.label  ?? builtIn?.label  ?? null,
    labelSource: uCfg.label  ? 'user' : (builtIn?.source ?? null),
    docker,
    cmdline,
    userNote:    uCfg.note   ?? null,
    online: true,
  };
}

function scanLivePorts() {
  const dockerMap = buildDockerMap();
  const userCfg   = loadUserCfg();
  return PLATFORM === 'win32'
    ? scanWindows(dockerMap, userCfg)
    : scanUnix(dockerMap, userCfg);
}

// ── HTTP probe (async) ────────────────────────────────────────────────────────
function probeHttp(port) {
  return new Promise((resolve) => {
    const done = (result) => { clearTimeout(timer); resolve(result); };
    const timer = setTimeout(() => done({ status: 'timeout' }), 1500);
    const req = http.get({ hostname: '127.0.0.1', port, path: '/', timeout: 1500 }, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; if (body.length > 3000) res.destroy(); });
      res.on('end', () => {
        const title = body.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]?.trim() ?? null;
        done({
          status:      res.statusCode,
          title,
          poweredBy:   res.headers['x-powered-by']               ?? null,
          contentType: res.headers['content-type']?.split(';')[0] ?? null,
        });
      });
      res.on('error', () => done({ status: 'error' }));
    });
    req.on('error',   () => done({ status: 'closed' }));
    req.on('timeout', () => { req.destroy(); done({ status: 'timeout' }); });
  });
}

// ── Routes ────────────────────────────────────────────────────────────────────
app.get('/api/ports', (req, res) => {
  const showSystem  = req.query.showSystem  === '1';
  const showOffline = req.query.showOffline === '1';
  const liveMap     = scanLivePorts();
  const userCfg     = loadUserCfg();
  const result      = [];

  for (const [, entry] of liveMap) {
    if (!showSystem && entry.isSystem) continue;
    result.push(entry);
  }

  if (showOffline) {
    for (const [portStr, info] of Object.entries(PORT_LABELS)) {
      const p = parseInt(portStr);
      if (liveMap.has(p)) continue;
      const uCfg = userCfg[portStr] ?? {};
      result.push({
        command: null, pid: null, user: null, port: p,
        addr: null, isSystem: false, docker: null, cmdline: null,
        label:       uCfg.label ?? info.label,
        labelSource: uCfg.label ? 'user' : info.source,
        userNote:    uCfg.note ?? null,
        online: false,
      });
    }
    // Also include user-config ports not in PORT_LABELS
    for (const [portStr, uCfg] of Object.entries(userCfg)) {
      const p = parseInt(portStr);
      if (liveMap.has(p) || PORT_LABELS[p]) continue;
      result.push({
        command: null, pid: null, user: null, port: p,
        addr: null, isSystem: false, docker: null, cmdline: null,
        label: uCfg.label ?? null, labelSource: 'user',
        userNote: uCfg.note ?? null, online: false,
      });
    }
  }

  result.sort((a, b) => a.port - b.port);
  res.json(result);
});

app.get('/api/probe/:port', async (req, res) => {
  const port = parseInt(req.params.port);
  if (isNaN(port)) return res.status(400).json({ error: 'invalid port' });
  const result = await probeHttp(port);
  res.json(result);
});

// Save / update user note for a port
app.post('/api/note', (req, res) => {
  const { port, label, note } = req.body;
  if (!port) return res.status(400).json({ error: 'port required' });
  const cfg = loadUserCfg();
  const key = String(port);
  if (!cfg[key]) cfg[key] = {};
  if (label !== undefined) cfg[key].label = label || undefined;
  if (note  !== undefined) cfg[key].note  = note  || undefined;
  // Clean up empty entries
  if (!cfg[key].label && !cfg[key].note) delete cfg[key];
  else {
    if (!cfg[key].label) delete cfg[key].label;
    if (!cfg[key].note)  delete cfg[key].note;
  }
  saveUserCfg(cfg);
  res.json({ ok: true, config: cfg[key] ?? null });
});

app.listen(PORT, () => {
  console.log(`Port Dashboard  →  http://localhost:${PORT}  [${PLATFORM}]`);
});
