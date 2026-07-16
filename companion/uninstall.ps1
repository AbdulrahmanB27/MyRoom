# Removes the MyRoom companion background service: stops the server and
# deletes the Startup launcher. Your data file is never touched.
$ErrorActionPreference = 'Stop'

$existing = Get-NetTCPConnection -LocalPort 13180 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
  Stop-Process -Id $existing.OwningProcess -Force -Confirm:$false
  Write-Host 'Stopped the running companion.'
} else {
  Write-Host 'Companion was not running.'
}

$launcher = Join-Path ([Environment]::GetFolderPath('Startup')) 'MyRoom Companion.vbs'
if (Test-Path $launcher) {
  Remove-Item $launcher -Confirm:$false
  Write-Host 'Removed the login launcher.'
}

Write-Host "Data stays at $env:APPDATA\MyRoom\data.json - delete it yourself if you mean to."
