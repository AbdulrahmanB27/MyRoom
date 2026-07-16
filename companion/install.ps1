# Installs the MyRoom companion as a background service:
#  - writes a hidden-window launcher (wscript + .vbs, no console flash)
#  - drops it in the user's Startup folder so it runs at every login
#  - starts it now
# Re-run any time (e.g. after `npm run build`) - it restarts the server.
# Undo with companion/uninstall.ps1.
$ErrorActionPreference = 'Stop'

$repo = Split-Path -Parent $PSScriptRoot
$serverPath = Join-Path $repo 'companion\server.mjs'
$distPath = Join-Path $repo 'dist\index.html'
$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { Write-Error 'node.exe not found on PATH - install Node.js first.'; exit 1 }
if (-not (Test-Path $distPath)) { Write-Error "No build found at $distPath - run 'npm run build' first."; exit 1 }

# Stop a running instance so the restart picks up a fresh build.
$existing = Get-NetTCPConnection -LocalPort 13180 -State Listen -ErrorAction SilentlyContinue
if ($existing) {
  Stop-Process -Id $existing.OwningProcess -Force -Confirm:$false
  Start-Sleep -Milliseconds 400
  Write-Host 'Stopped the running companion.'
}

# Hidden launcher: wscript runs node with no window at all.
$launcher = Join-Path ([Environment]::GetFolderPath('Startup')) 'MyRoom Companion.vbs'
$vbs = 'CreateObject("WScript.Shell").Run """' + $node + '"" ""' + $serverPath + '""", 0, False'
Set-Content -Path $launcher -Value $vbs -Encoding ASCII

# Start it now, the same hidden way login will.
Start-Process wscript.exe -ArgumentList "`"$launcher`""
Start-Sleep -Milliseconds 900

try {
  $ping = Invoke-RestMethod 'http://127.0.0.1:13180/api/ping' -TimeoutSec 3
  if ($ping.app -eq 'myroom-companion') {
    Write-Host 'MyRoom companion installed and running at http://localhost:13180'
    Write-Host "Starts automatically at login (launcher: $launcher)"
    Write-Host "Data file: $env:APPDATA\MyRoom\data.json"
  } else {
    Write-Warning 'Port 13180 answered but not as the companion - is something else using it?'
  }
} catch {
  Write-Warning "Companion did not answer on http://127.0.0.1:13180 - start it manually with 'npm run companion' to see the error."
}
