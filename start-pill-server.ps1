# ============================================================
# DoseUp — Start Pill Detection Server (inference-sdk)
# Runs the Python FastAPI server on http://localhost:8765
# ============================================================

$projectDir = $PSScriptRoot
$venvPython = Join-Path $projectDir ".venv\Scripts\python.exe"
$serverScript = Join-Path $projectDir "pill-server.py"

if (-not (Test-Path $venvPython)) {
    Write-Host "Virtual environment not found at $venvPython" -ForegroundColor Red
    Write-Host "Run: python -m venv .venv  then  .venv\Scripts\pip install -U inference-sdk fastapi uvicorn" -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path $serverScript)) {
    Write-Host "pill-server.py not found" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  DoseUp Pill Detection Server" -ForegroundColor Cyan
Write-Host "  http://localhost:8765" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Model : $(if ($env:ROBOFLOW_MODEL) { $env:ROBOFLOW_MODEL } else { 'doseup/2' })" -ForegroundColor Green
Write-Host "Press Ctrl+C to stop" -ForegroundColor Gray
Write-Host ""

& $venvPython $serverScript
