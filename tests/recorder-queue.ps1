$ErrorActionPreference = 'Stop'
$root = Join-Path ([IO.Path]::GetTempPath()) ('nupix-queue-test-' + [Guid]::NewGuid())
$null=New-Item -ItemType Directory -Path $root
$requestFile = Join-Path $root 'recorder-request.json'
$activeFile = Join-Path $root 'recorder-request.active.json'
$path = (Resolve-Path (Join-Path $PSScriptRoot '../scripts/start-nupix-highlights.ps1')).Path
$errors = $null
$tree = [Management.Automation.Language.Parser]::ParseFile($path, [ref]$null, [ref]$errors)
if ($errors) {throw 'Launcher parse error'}
foreach ($fn in $tree.FindAll({param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] -and $n.Name -in 'Read-RecorderJson','Get-RecorderQueue','Add-RecorderRequest'},$true)){
 . ([scriptblock]::Create($fn.Extent.Text))
}
try {
  $ids = @(1..11 | ForEach-Object { [Guid]::NewGuid().ToString() })
  foreach ($id in $ids[0..9]) { Add-RecorderRequest $id $null }
  Add-RecorderRequest $ids[3] $null
  $refused = $false
  try { Add-RecorderRequest $ids[10] $null } catch { $refused = $_.Exception.Message -like 'All 10*' }
  if (!$refused) {throw 'Capacity check failed'}
  $files = @(Get-RecorderQueue)
  if ($files.Count -ne 10) {throw 'Duplicate or missing item'}
  foreach ($i in 0..9) {
    if ((Read-RecorderJson $files[$i]).matchId -ne $ids[$i]) { throw 'Order changed' }
  }
  [IO.File]::Move($files[0],$activeFile)
  Add-RecorderRequest $ids[0] $null
  Add-RecorderRequest $ids[10] $null
  if (@(Get-RecorderQueue).Count -ne 10) {throw 'Active item consumed a slot'}
  Remove-Item -LiteralPath $files[1]
  # Exercise the real dispatch block with fake task and process controls.
  function Get-Process { param($Name) $Name -eq 'steam' }
  function Start-ScheduledTask { param($InputObject) $null }
  $statusFile = Join-Path $root 'missing.json'
  $dispatch = $tree.Find({param($n) $n -is [Management.Automation.Language.IfStatementAst] -and $n.Extent.Text.StartsWith('if (!$StatusOnly)')},$true)
  foreach ($state in 'Running','Ready') {
    $task = @{State=$state}
    $matchId = $null
    & ([scriptblock]::Create($dispatch.Extent.Text))
    $jobs = @(Get-RecorderQueue)
    if ($jobs.Count -ne 10 -or $null -ne (Read-RecorderJson $jobs[-1]).matchId) { throw "Recent request lost while $state" }
    Remove-Item -LiteralPath $jobs[-1]
  }
  'FIFO, duplicate, overflow, recent requests and active slot passed'
} finally {
  foreach ($path in (@(Get-RecorderQueue) + @($activeFile))) {
    if ((Split-Path $path -Parent) -eq $root -and (Test-Path -LiteralPath $path)) { Remove-Item -LiteralPath $path }
  }
  [IO.Directory]::Delete($root)
}
