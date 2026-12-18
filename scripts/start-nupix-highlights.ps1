[CmdletBinding()]
param([switch]$Quiet, [switch]$StatusOnly, [switch]$DemosOnly, [string]$MatchRequest)

$ErrorActionPreference = 'Stop'
$taskName = 'Ka Hviss Steam Replay Sync'
$root = Join-Path $env:LOCALAPPDATA 'KaHvissReplaySync'
$settings = Join-Path $root 'capture\settings.json'
$statusFile = Join-Path $root 'recorder-status.json'
$requestFile = Join-Path $root 'recorder-request.json'
$activeFile = Join-Path $root 'recorder-request.active.json'
$matchPattern = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}'
$codePattern = 'CSGO(?:-[ABCDEFGHJKLMNOPQRSTUVWXYZabcdefhijkmnopqrstuvwxyz23456789]{5}){5}'
$site = 'https://nupix.vercel.app'

function Read-RecorderJson([string]$Path) {
  try { Get-Content -LiteralPath $Path -Raw -Encoding UTF8 -ErrorAction Stop | ConvertFrom-Json }
  catch { $null }
}

function Get-RecorderQueue {
  if (Test-Path -LiteralPath $requestFile -PathType Leaf) { $requestFile }
  Get-ChildItem -LiteralPath $root -File -Filter 'recorder-request-*.json' |
    Where-Object { $_.Name -cmatch '^recorder-request-\d{19}-[0-9a-f]{32}\.json$' } |
    Sort-Object Name | Select-Object -ExpandProperty FullName
}

function Add-RecorderRequest($MatchId, $ShareCode) {
  $lock = [Threading.Mutex]::new($false, 'Local\NupixRecordingQueue')
  $held = $false
  try {
    try { $held = $lock.WaitOne(5000) } catch [Threading.AbandonedMutexException] { $held = $true }
    if (!$held) { throw 'Recording queue is busy. Please try again.' }
    $pending = @(Get-RecorderQueue)
    foreach ($path in ($pending + @($activeFile))) {
      if (!(Test-Path -LiteralPath $path -PathType Leaf)) { continue }
      $item = Read-RecorderJson $path
      if (!$item) { throw 'Recording queue changed or is unreadable. Check the recorder and retry.' }
      if ($item.matchId -eq $MatchId) {
        if ($ShareCode -and $item.shareCode -cne $ShareCode) { throw 'This match is queued with different settings. Wait for it to finish.' }
        return
      }
    }
    if ($pending.Count -ge 10) { throw 'All 10 recording slots are full. Try again when the next match starts.' }
    $ticks = [DateTime]::UtcNow.Ticks
    if ($pending.Count -and [IO.Path]::GetFileName($pending[-1]) -match '^recorder-request-(\d{19})-') {
      $ticks = [Math]::Max($ticks, ([long]$Matches[1] + 1))
    }
    $target = Join-Path $root ('recorder-request-{0:D19}-{1:N}.json' -f $ticks, [Guid]::NewGuid())
    $job = @{ matchId = $MatchId }
    if ($ShareCode) { $job.shareCode = $ShareCode }
    $staged = "$target.tmp"
    [IO.File]::WriteAllText($staged, ($job | ConvertTo-Json -Compress))
    try { [IO.File]::Move($staged, $target) }
    finally { if (Test-Path -LiteralPath $staged) { Remove-Item -LiteralPath $staged } }
  } finally {
    if ($held) { $lock.ReleaseMutex() }
    $lock.Dispose()
  }
}

function Find-DemoFolder {
  if ($env:KA_HVISS_REPLAYS -and (Test-Path -LiteralPath $env:KA_HVISS_REPLAYS -PathType Container)) {
    return (Resolve-Path -LiteralPath $env:KA_HVISS_REPLAYS).Path
  }
  $steam = (Get-ItemProperty -LiteralPath 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
  if (!$steam) { $steam = Join-Path ${env:ProgramFiles(x86)} 'Steam' }
  $libraries = @($steam)
  $config = Join-Path $steam 'steamapps\libraryfolders.vdf'
  if (Test-Path -LiteralPath $config -PathType Leaf) {
    $libraries += [regex]::Matches((Get-Content -LiteralPath $config -Raw), '(?m)^\s*"path"\s+"([^"]+)"') |
      ForEach-Object { $_.Groups[1].Value.Replace('\\', '\') }
  }
  $locations = $libraries | Select-Object -Unique | ForEach-Object {
    Join-Path $_ 'steamapps\common\Counter-Strike Global Offensive\game\csgo\replays'
  }
  foreach ($path in $locations) {
    if (Test-Path -LiteralPath $path -PathType Container) { return $path }
  }
  foreach ($path in $locations) {
    if (Test-Path -LiteralPath (Split-Path -Parent $path) -PathType Container) {
      return (New-Item -ItemType Directory -Path $path -Force).FullName
    }
  }
}

function Show-Message([string]$Message) {
  if ($Quiet) { Write-Output $Message }
  else {
    $shell = New-Object -ComObject WScript.Shell
    [void]$shell.Popup($Message, 10, 'Nupix', 48)
  }
}

function Show-Recorder {
  Add-Type -AssemblyName System.Windows.Forms,System.Drawing,System.Net.Http
  [Windows.Forms.Application]::EnableVisualStyles()
  $window = New-Object Windows.Forms.Form
  $window.Text = 'Nupix recorder'
  $window.StartPosition = 'CenterScreen'
  $window.ClientSize = [Drawing.Size]::new(500, 258)
  $window.MinimumSize = [Drawing.Size]::new(480, 290)
  $window.Font = [Drawing.Font]::new('Segoe UI', 10)
  $window.Padding = [Windows.Forms.Padding]::new(20)
  $layout = New-Object Windows.Forms.FlowLayoutPanel
  $layout.Dock = 'Fill'
  $layout.FlowDirection = 'TopDown'
  $layout.WrapContents = $false
  $window.Controls.Add($layout)
  $heading = New-Object Windows.Forms.Label
  $heading.AutoSize = $true
  $heading.Font = [Drawing.Font]::new('Segoe UI', 17, [Drawing.FontStyle]::Bold)
  $layout.Controls.Add($heading)
  $matchLabel = New-Object Windows.Forms.Label
  $matchLabel.AutoSize = $true
  $layout.Controls.Add($matchLabel)
  $detail = New-Object Windows.Forms.Label
  $detail.AutoSize = $true
  $detail.MaximumSize = [Drawing.Size]::new(420, 0)
  $detail.Margin = [Windows.Forms.Padding]::new(3, 8, 3, 8)
  $layout.Controls.Add($detail)
  $queue = New-Object Windows.Forms.Label
  $queue.Text = 'A recording request is queued.'
  $queue.AutoSize = $true
  $layout.Controls.Add($queue)
  $watch = New-Object Windows.Forms.LinkLabel
  $watch.AutoSize = $true
  $watch.Margin = [Windows.Forms.Padding]::new(3, 10, 3, 3)
  $watch.add_LinkClicked({ if ($watch.Tag) { Start-Process -FilePath $watch.Tag } })
  $layout.Controls.Add($watch)
  $phases = @{
    checking = 'Checking for demos'; downloading = 'Downloading demo'; preparing = 'Preparing match'; recording = 'Recording';
    editing = 'Editing clips'; uploading = 'Uploading'; deploying = 'Publishing to Nupix';
    done = 'Done'; error = 'Recording needs attention'; waiting = 'Recording queued'
  }
  $http = New-Object Net.Http.HttpClient
  $http.Timeout = [TimeSpan]::FromSeconds(5)
  $check = @{ Asset = ''; Request = $null; Probe = $null; At = [DateTime]::MinValue; Ready = $false; LastStarted = $null }
  $timer = New-Object Windows.Forms.Timer
  $timer.Interval = 1500
  $refresh = {
    $taskState = (Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue).State
    $busy = $taskState -in 'Running', 'Queued'
    $pending = @(Get-RecorderQueue)
    $waiting = $pending.Count
    $head = if (Test-Path -LiteralPath $activeFile) { $activeFile } else { $pending[0] }
    $queued = $waiting -gt 0 -or (Test-Path -LiteralPath $activeFile -PathType Leaf)
    $queue.Text = "$waiting / 10 waiting  |  Oldest first"
    $gameOpen = $queued -and [bool](Get-Process cs2 -ErrorAction SilentlyContinue)
    $steamOpen = $queued -and [bool](Get-Process steam -ErrorAction SilentlyContinue)
    if (!$steamOpen -or $gameOpen) { $check.LastStarted = $null }
    if (!$busy -and $queued -and $taskState -eq 'Ready' -and $steamOpen -and !$gameOpen -and
        $head -ne $check.LastStarted) {
      Start-ScheduledTask -TaskName $taskName
      $check.LastStarted = $head
      $busy = $true
    }
    $state = Read-RecorderJson $statusFile
    $queue.Visible = $queued
    $matchLabel.Text = if ($state.match) {
      $map = ($state.match.map -replace '^(de|cs)_', '' -replace '_', ' ').ToUpperInvariant()
      $date = ([DateTimeOffset]$state.match.finishedAt).ToLocalTime().ToString('g')
      "$map  |  $($state.match.score)  |  $date"
    } else { '' }
    $heading.Text = if ($state.phase -and $phases.ContainsKey($state.phase)) { $phases[$state.phase] }
      elseif ($busy) { 'Starting recorder' } else { 'Recorder ready' }
    $detail.Text = if ($state.message) { $state.message } else { 'Start a recording from Nupix to see it here.' }
    if (!$busy -and $state.phase -in 'checking', 'downloading', 'preparing', 'recording', 'editing', 'uploading') {
      $heading.Text = 'Recorder stopped'
      $detail.Text = 'The last run ended before finishing. Start a new check to resume.'
    }
    $assetPattern = "^/highlight-videos/$matchPattern/v[23]/round-\d+(?:-\d+){0,2}\.mp4$"
    if ($check.Asset -ne [string]$state.pending.asset) {
      if ($check.Request) { $check.Request.Dispose() }
      $check.Asset = [string]$state.pending.asset
      $check.Request = $null
      $check.Probe = $null
      $check.Ready = $false
      $check.At = [DateTime]::MinValue
    }
    if ($check.Probe -and $check.Probe.IsCompleted) {
      if ($check.Probe.Status -eq 'RanToCompletion') {
        $response = $check.Probe.Result
        $check.Ready = $response.IsSuccessStatusCode -and $response.Content.Headers.ContentType.MediaType -eq 'video/mp4'
        $response.Dispose()
      }
      $check.Request.Dispose()
      $check.Probe = $null
      $check.Request = $null
    }
    if (!$check.Ready -and !$check.Probe -and $check.Asset -match $assetPattern -and [DateTime]::UtcNow -ge $check.At) {
      $check.At = [DateTime]::UtcNow.AddSeconds(10)
      $check.Request = [Net.Http.HttpRequestMessage]::new([Net.Http.HttpMethod]::Head, ($site + $check.Asset))
      $check.Probe = $http.SendAsync($check.Request, [Net.Http.HttpCompletionOption]::ResponseHeadersRead)
    }
    $ready = $state.latest
    if ($check.Ready) {
      $ready = $state.pending
      if (!$busy -or $state.phase -in 'deploying', 'uploading') {
        $heading.Text = 'Done'
        $detail.Text = "$($ready.count) first-person clips are ready on Nupix."
      }
    }
    if ($queued -and !$busy) {
      $heading.Text = 'Recording queued'
      $matchLabel.Text = ''
      $detail.Text = if ($gameOpen) { 'Nupix will render this request after you close Counter-Strike 2.' }
        elseif (!$steamOpen) { 'Open Steam and Nupix will start the queued recording.' }
        else { 'The recorder will start as soon as it is available.' }
    }
    $watch.Tag = $null
    if ($ready.id -match "^$matchPattern$" -and $ready.key -match '^\d+-\d+(?:-\d+)?$') {
      $watch.Tag = "$site/#highlights/$($ready.id)/$($ready.key)"
      $watch.Text = if ($state.match.id -eq $ready.id) { "Watch new clips on Nupix ($($ready.count))" } else { 'Watch latest published clips on Nupix' }
    }
    $watch.Visible = [bool]$watch.Tag
  }
  $timer.add_Tick($refresh)
  $window.add_Shown({ $window.Activate() })
  try {
    & $refresh
    $timer.Start()
    [void]$window.ShowDialog()
  } finally {
    $timer.Dispose()
    $http.Dispose()
    if ($check.Request) { $check.Request.Dispose() }
    $window.Dispose()
  }
}

try {
  if ($DemosOnly) {
    $folder = Find-DemoFolder
    if (!$folder) { throw 'Nupix could not find the Steam CS2 replay folder.' }
    if ($Quiet) { Write-Output $folder } else { Invoke-Item -LiteralPath $folder }
    exit 0
  }
  if ($MatchRequest) {
    if ($MatchRequest -match "\Anupix-record-match://($matchPattern)(?:/((?-i:$codePattern)))?/?\z") {
      $matchId = $Matches[1].ToLowerInvariant()
      $shareCode = $Matches[2]
    } else {
      throw 'That Nupix match link is invalid.'
    }
  }
  $task = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  if (!$task -or !(Test-Path -LiteralPath $settings -PathType Leaf)) {
    throw 'The Nupix highlight recorder is not set up on this Windows account.'
  }
  if (!$StatusOnly) {
    $busy = $task.State -in 'Running', 'Queued'
    if (!$busy -and $task.State -ne 'Ready') { throw 'The Nupix replay sync task is unavailable.' }
    $canStart = !$busy -and (Get-Process steam -ErrorAction SilentlyContinue) -and !(Get-Process cs2 -ErrorAction SilentlyContinue)
    $current = Read-RecorderJson $statusFile
    $newMatch = $matchId -and ($shareCode -or !$busy -or $current.match.id -ne $matchId -or $current.phase -in 'done', 'error')
    if ($newMatch -or !$matchId) {
      Add-RecorderRequest $matchId $shareCode
    }
    if ($canStart) { Start-ScheduledTask -InputObject $task }
  }
  if ($Quiet) {
    if ($StatusOnly) { Read-RecorderJson $statusFile | ConvertTo-Json -Depth 5 }
    elseif (@(Get-RecorderQueue).Count) { Write-Output "Nupix queue: $(@(Get-RecorderQueue).Count) / 10 waiting." }
    else { Write-Output 'Nupix is checking for demos or already recording.' }
  } else { Show-Recorder }
} catch {
  Show-Message $_.Exception.Message
  exit 1
}
