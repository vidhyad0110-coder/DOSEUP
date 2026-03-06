# MedGuardian Dev Startup Script
# Starts Firebase Emulator + Next.js dev server together

Write-Host "Starting Firebase Emulator..." -ForegroundColor Cyan

# Start Firebase Emulator in background
$emulator = Start-Process -FilePath "npx" -ArgumentList "firebase", "emulators:start", "--project", "demo-medguardian" `
  -PassThru -NoNewWindow

Write-Host "Waiting for emulator to be ready (6 seconds)..." -ForegroundColor Yellow
Start-Sleep -Seconds 6

Write-Host "Starting Next.js dev server..." -ForegroundColor Cyan
Start-Process -FilePath "npx" -ArgumentList "next", "dev" -NoNewWindow -Wait

# Cleanup
$emulator | Stop-Process -ErrorAction SilentlyContinue
