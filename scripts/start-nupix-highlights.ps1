[CmdletBinding()]
param([switch]$Quiet)

$ErrorActionPreference = 'Stop'
$taskName = 'Ka Hviss Steam Replay Sync'
$settings = Join-Path $env:LOCALAPPDATA 'KaHvissReplaySync\capture\settings.json'
$exitCode = 0
try {
  $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if (!$task -or !(Test-Path -LiteralPath $settings -PathType Leaf)) {
    $message = 'The Nupix highlight recorder is not set up on this Windows account.'
    $exitCode = 1
  } elseif ($task.State -in 'Running', 'Queued') {
    $message = 'The Nupix replay sync is already running.'
  } elseif ($task.State -ne 'Ready') {
    $message = 'The Nupix replay sync task is unavailable.'
    $exitCode = 1
  } elseif (Get-Process cs2 -ErrorAction SilentlyContinue) {
    $message = 'Close Counter-Strike 2 before starting the Nupix recorder.'
    $exitCode = 1
  } elseif (!(Get-Process steam -ErrorAction SilentlyContinue)) {
    $message = 'Open Steam before starting the Nupix recorder.'
    $exitCode = 1
  } else {
    Start-ScheduledTask -InputObject $task
    $message = 'Nupix started checking for new replays. Any captured clips will appear on Highlights after publishing.'
  }
} catch {
  $message = 'Nupix could not start the replay sync task.'
  $exitCode = 1
}

if ($Quiet) {
  Write-Output $message
} else {
  $shell = New-Object -ComObject WScript.Shell
  $icon = if ($exitCode) { 48 } else { 64 }
  [void]$shell.Popup($message, 8, 'Nupix highlights', $icon)
}
exit $exitCode
