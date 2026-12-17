# Run from a signed-in Windows account with Steam, Node 24+, Git and Python 3.
[CmdletBinding()]
param([switch]$Update)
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
$taskName = 'Ka Hviss Steam Replay Sync'
$needsDependencies = !$Update
if ($Update) {
  $task = Get-ScheduledTask -TaskName $taskName
  if ($task.State -in 'Running', 'Queued') { throw 'The recorder is busy. Run the update after it finishes.' }
  $runtimeLock = Join-Path $runtime 'package-lock.json'
  $needsDependencies = !(Test-Path -LiteralPath $runtimeLock) -or
    !(Test-Path -LiteralPath (Join-Path $runtime 'node_modules\cs2parser')) -or
    (Get-FileHash -LiteralPath $runtimeLock).Hash -ne (Get-FileHash -LiteralPath (Join-Path $repo 'package-lock.json')).Hash
} else {
  $archive = Join-Path $root 'boiler-1.7.0.zip'
  if (!(Test-Path -LiteralPath $archive)) {
    Invoke-WebRequest 'https://github.com/akiver/boiler-writter/releases/download/v1.7.0/boiler-writter-win-1.7.0.zip' -OutFile $archive
  }
  if ((Get-FileHash -LiteralPath $archive).Hash -ne 'eda6ce361215c4c0427332e55811ffd621755b264ae7df0f5385ef5916331141') {
    throw 'Unexpected Steam helper checksum.'
  }
  Expand-Archive -LiteralPath $archive -DestinationPath $boiler -Force
}
if (!(Test-Path -LiteralPath (Join-Path $boiler 'bin\boiler-writter.exe'))) {
  throw 'Steam helper executable is missing.'
}
# Keep the installed program independent of the editable project and the data publisher.
foreach ($file in 'package.json','package-lock.json','scripts/steam-sync.mjs','scripts/replay-publisher.mjs','scripts/publishing-pull-request.mjs','scripts/publishing-quality.mjs','scripts/publishing-recovery.mjs','scripts/publishing-vercel.mjs','scripts/recorder-preflight.mjs','scripts/steam-matches.mjs','scripts/archive-match-stats.mjs',
  'scripts/steam-teammates.mjs','scripts/manage-steam-teammates.mjs','scripts/steam-protect.ps1','src/replay/steam-setup.ts',
  'scripts/run-steam-sync-hidden.vbs','scripts/publishing-auto-merge.mjs','scripts/publishing-generated.mjs','scripts/coverage-policy.mjs',
  'scripts/unpack-demo.py','scripts/record-highlight.mjs','src/replay/highlights.ts',
  'src/replay/highlight-impact.ts','src/replay/live-odds.ts','src/replay/playback.ts','src/replay/motion.ts',
  'src/replay/highlight-quality.ts','src/replay/video-format.ts','src/replay/parse.ts',
  'src/replay/review.ts','src/replay/share-code.ts','src/replay/highlight-evidence.ts','src/replay/match-events.ts','src/replay/whiffs.ts',
  'src/replay/economy.ts','src/replay/utility.ts','shared/players.ts','src/data/match-stat-history.ts') {
  $to = Join-Path $runtime $file
  New-Item -ItemType Directory -Force -Path (Split-Path $to -Parent) | Out-Null
  Copy-Item -LiteralPath (Join-Path $repo $file) -Destination $to -Force
}
if ($needsDependencies) {
  & npm.cmd ci --prefix $runtime --omit=dev --ignore-scripts --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'Could not install the sync dependencies.' }
}
if ($Update) { Write-Output 'The existing Windows recorder has been updated.'; return }
$worker = Join-Path $runtime 'scripts\steam-sync.mjs'
$wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
$hidden = Join-Path $runtime 'scripts\run-steam-sync-hidden.vbs'
$action = New-ScheduledTaskAction -Execute $wscript -Argument ('//B //NoLogo "{0}" "{1}" "{2}"' -f $hidden,$node,$worker) -WorkingDirectory $runtime
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(2) -RepetitionInterval (New-TimeSpan -Minutes 30)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)
Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Select-Object TaskName,State
