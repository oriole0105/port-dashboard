# Port Dashboard

> 本機服務 port 即時監控儀表板 · Local service port monitoring dashboard

---

## 中文說明

### 專案簡介

Port Dashboard 是一個輕量的本機網頁工具，讓你一眼看清楚**目前機器上有哪些 port 正在監聽**，以及它們分別是哪個程序、什麼服務在使用。

開發者每天同時跑多個服務（Vite dev server、資料庫、Ollama、Docker container…），經常忘記哪個 port 開著、是什麼東西在佔用。Port Dashboard 就是為了解決這個問題而生。

### 主要功能

| 功能 | 說明 |
|------|------|
| **即時 Port 掃描** | 使用 `lsof`（macOS/Linux）或 PowerShell（Windows）列出所有 TCP LISTEN port |
| **程序識別** | 自動顯示佔用 port 的程序名稱、PID、執行命令列 |
| **Docker 整合** | 自動偵測 Docker container 的 port mapping，顯示 container 名稱、image、狀態 |
| **HTTP 探測** | 對每個 online port 發送 HTTP 請求，顯示回應狀態碼與頁面 title |
| **內建 Port 標籤** | 預設收錄常用 port 對應（Redis 6379、PostgreSQL 5432、Ollama 11434、Vite 5173 等） |
| **自訂備註** | 可對任何 port 新增自訂標籤與備註，儲存於本機 `ports.user.json` |
| **已知 Port 離線顯示** | 「全部已知」模式可列出尚未啟動的已知服務 |
| **Dark / Light 主題** | 系統偏好自動套用，可手動切換 |
| **30 秒自動更新** | 無需手動重新整理，頁面自動輪詢 |

### 支援平台

- macOS（`lsof`）
- Linux（`lsof`）
- Windows（PowerShell `Get-NetTCPConnection`）

### 安裝與執行

**需求**：Node.js 18+

```bash
# 1. Clone 專案
git clone https://github.com/oriole0105/port-dashboard.git
cd port-dashboard

# 2. 安裝依賴
npm install

# 3. 啟動
npm start
```

啟動後開啟瀏覽器前往 **http://localhost:4090**

### 介面說明

- **Online only / 全部已知**：切換只顯示執行中的 port，或一併顯示尚未啟動的已知服務
- **系統 ports**：勾選後顯示 OS 系統程序佔用的 port（預設隱藏）
- **重新整理**：手動觸發掃描；頁面也會每 30 秒自動更新
- **port 卡片**：點擊備註區塊可新增或編輯備註，`Enter` 儲存，`Esc` 取消

### Port 標籤來源說明

| 標籤 | 意義 |
|------|------|
| `std` | 業界標準 default port（如 Redis 6379） |
| `user` | 你自行設定的標籤 |
| `observed` | 從 lsof 記錄中推測 |
| 🐳 `docker` | 由 Docker container 自動帶入 |

### 自訂 Port 標籤

備註與標籤會儲存在專案根目錄的 `ports.user.json`，格式如下：

```json
{
  "3030": {
    "label": "Video Studio",
    "note": "我的影片剪輯工具"
  }
}
```

可直接編輯此檔案，或透過頁面上的備註欄位操作。

---

## English

### Overview

Port Dashboard is a lightweight local web tool that gives you an instant overview of **which ports are currently listening on your machine** — along with which process and service is using each one.

Developers often run many services simultaneously (Vite dev server, databases, Ollama, Docker containers…) and lose track of what's running where. Port Dashboard solves that at a glance.

### Features

| Feature | Description |
|---------|-------------|
| **Live Port Scan** | Uses `lsof` (macOS/Linux) or PowerShell (Windows) to list all TCP LISTEN ports |
| **Process Info** | Shows the process name, PID, and command line for each port |
| **Docker Integration** | Auto-detects Docker container port mappings; shows container name, image, and status |
| **HTTP Probe** | Sends an HTTP request to each online port and displays the status code and page title |
| **Built-in Port Labels** | Pre-loaded labels for common ports (Redis 6379, PostgreSQL 5432, Ollama 11434, Vite 5173, etc.) |
| **Custom Notes** | Add custom labels and notes to any port; saved locally to `ports.user.json` |
| **Offline Known Ports** | "All known" mode lists services that are currently stopped |
| **Dark / Light Theme** | Follows system preference; can be toggled manually |
| **30-second Auto-refresh** | No manual refresh needed — the page polls automatically |

### Platform Support

- macOS (via `lsof`)
- Linux (via `lsof`)
- Windows (via PowerShell `Get-NetTCPConnection`)

### Installation

**Requirements**: Node.js 18+

```bash
# 1. Clone the repo
git clone https://github.com/oriole0105/port-dashboard.git
cd port-dashboard

# 2. Install dependencies
npm install

# 3. Start the server
npm start
```

Then open your browser at **http://localhost:4090**

### UI Guide

- **Online only / All known**: Toggle between showing only running ports, or also listing stopped known services
- **System ports**: Check to include OS system process ports (hidden by default)
- **Refresh button**: Manually trigger a scan; the page also auto-refreshes every 30 seconds
- **Port cards**: Click the note area on any card to add or edit a note — `Enter` to save, `Esc` to cancel

### Label Source Legend

| Badge | Meaning |
|-------|---------|
| `std` | Industry-standard default port (e.g. Redis 6379) |
| `user` | Label you set yourself |
| `observed` | Inferred from lsof history |
| 🐳 `docker` | Populated automatically from a Docker container |

### Custom Port Labels

Notes and labels are stored in `ports.user.json` at the project root:

```json
{
  "3030": {
    "label": "Video Studio",
    "note": "My video editing tool"
  }
}
```

You can edit this file directly or use the note field in the UI.

### Tech Stack

- **Backend**: Node.js + Express (single file `server.js`)
- **Frontend**: Vanilla HTML/CSS/JS + Tailwind CSS (CDN) — no build step required
- **Storage**: `ports.user.json` (local file, not committed)

### License

MIT
