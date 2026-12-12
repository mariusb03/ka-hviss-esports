# Run from a signed-in Windows account with Steam, Node 24+, Git and Python 3.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'KaHvissReplaySync'
$runtime = Join-Path $root 'runtime'
$repo = Split-Path $PSScriptRoot -Parent
$node = (Get-Command node.exe).Source
Get-Command git.exe,python.exe,npm.cmd | Out-Null
$version = & $node --version
if ([int]($version.TrimStart('v').Split('.')[0]) -lt 24) { throw 'Node 24 or newer is required.' }
$boiler = Join-Path $root 'boiler-1.7.0'
New-Item -ItemType Directory -Force -Path $root,$runtime | Out-Null
$archive = Join-Path $root 'boiler-1.7.0.zip'
if (!(Test-Path -LiteralPath $archive)) {
  Invoke-WebRequest 'https://github.com/akiver/boiler-writter/releases/download/v1.7.0/boiler-writter-win-1.7.0.zip' -OutFile $archive
}
if ((Get-FileHash -LiteralPath $archive).Hash -ne 'eda6ce361215c4c0427332e55811ffd621755b264ae7df0f5385ef5916331141') {
  throw 'Unexpected Steam helper checksum.'
}
Expand-Archive -LiteralPath $archive -DestinationPath $boiler -Force
if (!(Test-Path -LiteralPath (Join-Path $boiler 'bin\boiler-writter.exe'))) {
  throw 'Steam helper executable is missing.'
}
# Keep the installed program independent of the editable project and the data publisher.
foreach ($file in 'package.json','package-lock.json','scripts/steam-sync.mjs','scripts/steam-matches.mjs','scripts/archive-match-stats.mjs',
  'scripts/run-steam-sync-hidden.vbs',
  'scripts/unpack-demo.py','scripts/record-highlight.mjs','scripts/clip-hud.mjs','scripts/highlight-refresh.mjs','src/replay/highlights.ts',
  'src/replay/highlight-quality.ts','src/replay/video-format.ts','src/replay/parse.ts',
  'src/replay/review.ts','src/replay/highlight-evidence.ts','src/replay/match-events.ts','src/replay/whiffs.ts',
  'src/replay/economy.ts','src/replay/utility.ts','src/data/players.ts','src/data/match-stat-history.ts') {
  $to = Join-Path $runtime $file
  New-Item -ItemType Directory -Force -Path (Split-Path $to -Parent) | Out-Null
  Copy-Item -LiteralPath (Join-Path $repo $file) -Destination $to -Force
}
& npm.cmd ci --prefix $runtime --omit=dev --ignore-scripts --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'Could not install the sync dependencies.' }
$worker = Join-Path $runtime 'scripts\steam-sync.mjs'
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
$hidden = Join-Path $runtime 'scripts\run-steam-sync-hidden.vbs'
$action = New-ScheduledTaskAction -Execute $wscript -Argument ('//B //NoLogo "{0}" "{1}" "{2}"' -f $hidden,$node,$worker) -WorkingDirectory $runtime
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 30)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName 'Ka Hviss Steam Replay Sync' -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Select-Object TaskName,State
