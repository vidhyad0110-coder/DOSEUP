# ============================================================
# DoseUp — Start n8n locally for automated dose reminders
# Run this script in a separate PowerShell window
# ============================================================

Write-Host ""
Write-Host "╔══════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║   DoseUp  ·  n8n Scheduler Launcher          ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

# ── 1. Check Node ────────────────────────────────────────────
$nodeVersion = node --version 2>$null
if (-not $nodeVersion) {
    Write-Host "❌ Node.js not found. Install from https://nodejs.org" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Node $nodeVersion detected" -ForegroundColor Green

# ── 2. Install n8n if not present ───────────────────────────
$n8nPath = Get-Command n8n -ErrorAction SilentlyContinue
if (-not $n8nPath) {
    Write-Host "📦 Installing n8n globally (one-time setup)..." -ForegroundColor Yellow
    npm install -g n8n
    if ($LASTEXITCODE -ne 0) {
        Write-Host "❌ n8n install failed. Try: npm install -g n8n" -ForegroundColor Red
        exit 1
    }
}
Write-Host "✅ n8n is ready" -ForegroundColor Green

# ── 3. Set environment for n8n ────────────────────────────────
$env:N8N_PORT = "5678"
$env:N8N_BASIC_AUTH_ACTIVE = "false"      # No login needed for local use
$env:N8N_DIAGNOSTICS_ENABLED = "false"
$env:N8N_HIRING_BANNER_ENABLED = "false"
$env:EXECUTIONS_PROCESS = "main"

Write-Host ""
Write-Host "🚀 Starting n8n on http://localhost:5678 ..." -ForegroundColor Cyan
Write-Host ""
Write-Host "━━━━━━━━━━━━━━━ SETUP STEPS (first time) ━━━━━━━━━━━━━━━" -ForegroundColor Yellow
Write-Host "1. Browser will open at http://localhost:5678"
Write-Host "2. Click  Workflows → Import  (top menu)"
Write-Host "3. Import the file:  n8n-workflow.json  from this folder"
Write-Host "4. The workflow starts automatically — fires every 1 minute"
Write-Host "5. Check  Executions  tab to confirm it's running"
Write-Host "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" -ForegroundColor Yellow
Write-Host ""

# Open browser after short delay
Start-Job {
    Start-Sleep -Seconds 5
    Start-Process msedge "http://localhost:5678"
} | Out-Null

# Start n8n (blocking — keep this window open)
n8n start
