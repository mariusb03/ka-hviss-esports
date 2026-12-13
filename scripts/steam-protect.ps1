param([Parameter(Mandatory)][ValidateSet('protect', 'unprotect', 'api-key')][string]$Mode, [string]$Path)

$ErrorActionPreference = 'Stop'
if ($Mode -eq 'api-key') {
  $key = Read-Host 'Steam Web API key for the recorder' -AsSecureString
  if ($key.Length -ne 32) { throw 'The Steam Web API key should be 32 characters.' }
  $plain = [Net.NetworkCredential]::new('', $key).Password
  if ($plain -notmatch '^[a-fA-F0-9]{32}$') { throw 'Enter the key from Steam Community.' }
  $temp = "$Path.$PID.tmp"
  try {
    [IO.File]::WriteAllText($temp, (ConvertFrom-SecureString -SecureString $key))
    if ([IO.File]::Exists($Path)) { [IO.File]::Replace($temp, $Path, $null) }
    else { [IO.File]::Move($temp, $Path) }
  } finally { if ([IO.File]::Exists($temp)) { [IO.File]::Delete($temp) } }
} elseif ($Mode -eq 'protect') {
  $plain = [Console]::In.ReadToEnd()
  $secure = ConvertTo-SecureString -String $plain -AsPlainText -Force
  [Console]::Out.Write((ConvertFrom-SecureString -SecureString $secure))
} else {
  $secure = ConvertTo-SecureString -String ([Console]::In.ReadToEnd().Trim())
  [Console]::Out.Write([Net.NetworkCredential]::new('', $secure).Password)
}
