# ============================================================
# DoseUp — Windows Task Scheduler fallback
# Calls /api/cron/run every minute without needing n8n
# Run ONCE as Administrator to register the scheduled task
# ============================================================

$taskName = "DoseUp-MedicationReminder"
$scriptPath = "$PSScriptRoot\cron-poll.ps1"

# Write the tiny polling script that the task will run
@'
# DoseUp cron poll — called every minute by Windows Task Scheduler
try {
    $secret = "demo-cron-secret"
    $r = Invoke-WebRequest `
        -Uri "http://localhost:3000/api/cron/run" `
        -Method POST `
        -Headers @{ Authorization = "Bearer $secret" } `
        -UseBasicParsing `
        -TimeoutSec 20 `
        -ErrorAction Stop
    $body = $r.Content | ConvertFrom-Json
    $ts = Get-Date -Format "HH:mm:ss"
    Write-Host "[$ts] DoseUp cron OK — processed:$($body.result.processed) reminders:$($body.result.reminders)"
} catch {
    Write-Warning "DoseUp cron failed: $_"
}
'@ | Set-Content -Path $scriptPath -Encoding UTF8

Write-Host "✅ Poll script written to $scriptPath" -ForegroundColor Green

# Register Windows Task Scheduler task (runs every minute, even when not logged in)
$action  = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NonInteractive -WindowStyle Hidden -File `"$scriptPath`""
$trigger = New-ScheduledTaskTrigger -RepetitionInterval (New-TimeSpan -Minutes 1) -Once -At (Get-Date)
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew

# Remove old task if exists
Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue

Register-ScheduledTask `
    -TaskName $taskName `
    -Action $action `
    -Trigger $trigger `
    -Settings $settings `
    -Description "DoseUp — fires medication reminders every minute via Next.js cron API" `
    -RunLevel Highest `
    -Force

Write-Host ""
Write-Host "✅ Windows Task '$taskName' registered — runs every minute" -ForegroundColor Green
Write-Host "   View it: Task Scheduler → Task Scheduler Library → $taskName" -ForegroundColor Cyan
Write-Host ""
Write-Host "To remove:  Unregister-ScheduledTask -TaskName '$taskName' -Confirm:`$false" -ForegroundColor Gray
