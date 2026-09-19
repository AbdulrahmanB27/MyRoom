# Installs the MyRoom companion as a background service:
#  - writes a hidden-window launcher (wscript + .vbs, no console flash)
#  - drops it in the user's Startup folder so it runs at every login
#  - starts it now
# Re-run any time (e.g. after `npm run build`) - it restarts the server.
# -Lan opens it to the local network (phone on the same Wi-Fi syncs via
# http://<pc-ip>:13180 after entering the sync password the server
# generates - shown below and under Settings > Your data). Undo with
# companion/uninstall.ps1.
param([switch]$Lan)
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
# LAN preference lives in companion.json (the app's settings toggle it
# too); the launcher itself stays plain so the toggle survives restarts.
# Merge, never overwrite: the sync password in that file must survive.
if ($Lan) {
  $configDir = Join-Path $env:APPDATA 'MyRoom'
  $configPath = Join-Path $configDir 'companion.json'
  New-Item -ItemType Directory -Force $configDir | Out-Null
  $config = @{}
  if (Test-Path $configPath) {
    try {
      (Get-Content $configPath -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $config[$_.Name] = $_.Value }
    } catch {}
  }
  $config['lan'] = $true
  Set-Content -Path $configPath -Value ($config | ConvertTo-Json -Compress) -Encoding ASCII
}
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
    if ($Lan) {
      $ip = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.PrefixOrigin -eq 'Dhcp' } | Select-Object -First 1).IPAddress
      Write-Host "LAN mode: other devices on this network can use http://$($ip):13180"
      try {
        $password = (Get-Content "$env:APPDATA\MyRoom\companion.json" -Raw | ConvertFrom-Json).password
        if ($password) { Write-Host "Sync password (type it once on each device): $password" }
      } catch {}
      Write-Host 'The password is also under Settings > Your data in the app.'
    }
  } else {
    Write-Warning 'Port 13180 answered but not as the companion - is something else using it?'
  }
} catch {
  Write-Warning "Companion did not answer on http://127.0.0.1:13180 - start it manually with 'npm run companion' to see the error."
}
