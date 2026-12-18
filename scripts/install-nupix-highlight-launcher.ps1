# Register the website's on-demand launcher for the current Windows account.
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'KaHvissReplaySync'
$settings = Join-Path $root 'capture\settings.json'
if (!(Test-Path -LiteralPath $settings -PathType Leaf) -or
    !(Get-ScheduledTask -TaskName 'Ka Hviss Steam Replay Sync' -ErrorAction SilentlyContinue)) {
  throw 'Set up the Nupix Steam replay sync and highlight capture on this account first.'
}

if (!(Test-Path -LiteralPath (Join-Path $root 'runtime\scripts\recorder-queue.mjs') -PathType Leaf)) {
  throw 'Update the Steam sync worker before installing the ten-match launcher.'
}

$launcher = Join-Path $root 'start-nupix-highlights.ps1'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$command = '"{0}" -NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "{1}"' -f $powershell, $launcher
$handlers = @(
  @{ Name = 'nupix-record'; Label = 'Nupix Highlight Recorder'; Command = $command },
  @{ Name = 'nupix-recorder-status'; Label = 'Nupix Recorder Status'; Command = "$command -StatusOnly" },
  @{ Name = 'nupix-record-match'; Label = 'Nupix Record Match'; Command = ($command + ' -MatchRequest "%1"') },
  @{ Name = 'nupix-demo-folder'; Label = 'Nupix Demo Folder'; Command = "$command -DemosOnly" }
)
$registry = [Microsoft.Win32.Registry]::CurrentUser
foreach ($entry in $handlers) {
  $existing = $registry.OpenSubKey("Software\Classes\$($entry.Name)")
  if (!$existing) { continue }
  $existingHandler = $existing.OpenSubKey('shell\open\command')
  try {
    if (!$existingHandler -or $existingHandler.GetValue('') -ne $entry.Command) {
      throw "The $($entry.Name) URL scheme is already registered to a different command."
    }
  } finally {
    if ($existingHandler) { $existingHandler.Dispose() }
    $existing.Dispose()
  }
}

Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'start-nupix-highlights.ps1') -Destination $launcher -Force
foreach ($entry in $handlers) {
  $protocol = $registry.CreateSubKey("Software\Classes\$($entry.Name)")
  try {
    $protocol.SetValue('', "URL:$($entry.Label)")
    $protocol.SetValue('URL Protocol', '')
    $handler = $protocol.CreateSubKey('shell\open\command')
    try { $handler.SetValue('', $entry.Command) } finally { $handler.Dispose() }
  } finally {
    $protocol.Dispose()
  }
}
Write-Output 'The Nupix recorder, status, match and demo folder buttons are registered on this Windows account.'
