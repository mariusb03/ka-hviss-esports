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

$launcher = Join-Path $root 'start-nupix-highlights.ps1'
$powershell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
# The URL is deliberately not inserted into the command. This handler starts one fixed task.
$command = '"{0}" -NoLogo -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy RemoteSigned -File "{1}"' -f $powershell, $launcher
$keyPath = 'Software\Classes\nupix-record'
$registry = [Microsoft.Win32.Registry]::CurrentUser
$existing = $registry.OpenSubKey($keyPath)
if ($existing) {
  $existingHandler = $existing.OpenSubKey('shell\open\command')
  try {
    if (!$existingHandler -or $existingHandler.GetValue('') -ne $command) {
      throw 'The nupix-record URL scheme is already registered to a different command.'
    }
  } finally {
    if ($existingHandler) { $existingHandler.Dispose() }
    $existing.Dispose()
  }
}

Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'start-nupix-highlights.ps1') -Destination $launcher -Force
$protocol = $registry.CreateSubKey($keyPath)
try {
  $protocol.SetValue('', 'URL:Nupix Highlight Recorder')
  $protocol.SetValue('URL Protocol', '')
  $handler = $protocol.CreateSubKey('shell\open\command')
  try { $handler.SetValue('', $command) } finally { $handler.Dispose() }
} finally {
  $protocol.Dispose()
}
Write-Output 'The Nupix highlight button is registered on this Windows account.'
