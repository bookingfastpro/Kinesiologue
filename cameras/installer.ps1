# Installation automatique de "Mes Caméras" (Windows, PowerShell)
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host "Docker n'est pas installé. Installez Docker Desktop :"
  Write-Host "https://www.docker.com/products/docker-desktop/  puis relancez ce script."
  Start-Process "https://www.docker.com/products/docker-desktop/"
  exit 1
}

Write-Host "=== Configuration des caméras ==="
$neo = "bind = `"0.0.0.0`"`nbind_port = 8554`n"
$streams = ""
do {
  $name = Read-Host "Nom de la caméra (ex: jardin, sans espace)"
  $uid  = Read-Host "UID de la caméra"
  $user = Read-Host "Identifiant caméra [admin]"; if (-not $user) { $user = "admin" }
  $sec  = Read-Host "Mot de passe de la caméra" -AsSecureString
  $pass = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
  $neo += @"

[[cameras]]
name = "$name"
username = "$user"
password = "$pass"
uid = "$uid"
discovery = "cellular"
idle_disconnect = true

  [cameras.pause]
  on_client = true
  timeout = 2.1
"@
  $streams += "  ${name}: rtsp://neolink:8554/$name/mainStream`n  ${name}_sd: rtsp://neolink:8554/$name/subStream`n"
  $more = Read-Host "Ajouter une autre caméra ? (o/N)"
} while ($more -match '^[oOyY]')

Write-Host "=== Accès à l'app ==="
$appUser = Read-Host "Choisissez un identifiant pour l'app [moi]"; if (-not $appUser) { $appUser = "moi" }
$secA = Read-Host "Choisissez un mot de passe pour l'app" -AsSecureString
$appPass = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secA))

$utf8 = New-Object System.Text.UTF8Encoding($false)
[IO.File]::WriteAllText("$PSScriptRoot\neolink.toml", $neo, $utf8)
$yaml = @"
api:
  listen: ":1984"
  static_dir: "/www"
  username: "$appUser"
  password: "$appPass"

rtsp:
  listen: ""

webrtc:
  listen: ":8556"
  candidates:
    - stun:8556
  ice_servers:
    - urls: [ "stun:stun.l.google.com:19302" ]

streams:
$streams
"@
[IO.File]::WriteAllText("$PSScriptRoot\go2rtc.yaml", $yaml, $utf8)

docker compose pull
docker compose up -d
Write-Host ""
Write-Host "C'est lancé ! Ouverture de l'app : http://localhost:8080"
Start-Process "http://localhost:8080"
Write-Host "Journal de connexion aux caméras (Ctrl+C pour quitter) :"
docker logs -f neolink
