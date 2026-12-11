param(
  [Parameter(Mandatory = $true)]
  [string]$WatchFolder,
  [string]$OutputFolder = (Join-Path $env:USERPROFILE "MERET-data"),
  [string]$TaskName = "MERET Takeout Agent"
)

$ErrorActionPreference = "Stop"
$Python = (Get-Command py -ErrorAction SilentlyContinue).Source
if (-not $Python) {
  $Python = (Get-Command python -ErrorAction SilentlyContinue).Source
}
if (-not $Python) {
  throw "Python 3 was not found. Install Python 3.10+ and enable the py launcher or add python.exe to PATH."
}
if (-not (Test-Path -LiteralPath $WatchFolder -PathType Container)) {
  throw "Watch folder does not exist: $WatchFolder"
}

$AgentScript = Join-Path $PSScriptRoot "meret_takeout_agent.py"
if ((Split-Path -Leaf $Python) -eq "py.exe") {
  $Arguments = '-3 "' + $AgentScript + '" --watch "' + $WatchFolder + '" --output "' + $OutputFolder + '" --interval 60'
} else {
  $Arguments = '"' + $AgentScript + '" --watch "' + $WatchFolder + '" --output "' + $OutputFolder + '" --interval 60'
}

$Action = New-ScheduledTaskAction -Execute $Python -Argument $Arguments -WorkingDirectory $PSScriptRoot
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 2)
$Principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Description "Watches a local Google Takeout sync folder and maintains MERET's private event history." -Force | Out-Null
Start-ScheduledTask -TaskName $TaskName
Write-Host "Installed and started '$TaskName'."
Write-Host "Watch folder: $WatchFolder"
Write-Host "Output folder: $OutputFolder"
Write-Host "The local API listens on http://127.0.0.1:8765."
Write-Host "Copy the token from $OutputFolder\agent-token.txt into MERET's import panel."
