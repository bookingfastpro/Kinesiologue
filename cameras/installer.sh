#!/usr/bin/env bash
# Installation automatique de "Mes Caméras" (Mac / Linux / Raspberry Pi)
set -e
cd "$(dirname "$0")"

if ! command -v docker >/dev/null; then
  echo "Docker n'est pas installé."
  if [ "$(uname)" = "Darwin" ]; then
    echo "Installez Docker Desktop : https://www.docker.com/products/docker-desktop/ puis relancez ce script."
    exit 1
  fi
  echo "Installation de Docker..."; curl -fsSL https://get.docker.com | sudo sh
fi

echo "=== Configuration des caméras ==="
NEO="bind = \"0.0.0.0\"
bind_port = 8554
"
STREAMS=""
while true; do
  read -rp "Nom de la caméra (ex: jardin, sans espace) : " NAME
  read -rp "UID de la caméra : " UID_CAM
  read -rp "Identifiant caméra [admin] : " USER_CAM; USER_CAM=${USER_CAM:-admin}
  read -rsp "Mot de passe de la caméra : " PASS_CAM; echo
  NEO+="
[[cameras]]
name = \"$NAME\"
username = \"$USER_CAM\"
password = \"$PASS_CAM\"
uid = \"$UID_CAM\"
discovery = \"cellular\"
idle_disconnect = true

  [cameras.pause]
  on_client = true
  timeout = 2.1
"
  STREAMS+="  $NAME: rtsp://neolink:8554/$NAME/mainStream
  ${NAME}_sd: rtsp://neolink:8554/$NAME/subStream
"
  read -rp "Ajouter une autre caméra ? (o/N) : " MORE
  [[ "$MORE" =~ ^[oOyY] ]] || break
done

echo "=== Accès à l'app ==="
read -rp "Choisissez un identifiant pour l'app [moi] : " APP_USER; APP_USER=${APP_USER:-moi}
read -rsp "Choisissez un mot de passe pour l'app : " APP_PASS; echo

printf '%s' "$NEO" > neolink.toml
cat > go2rtc.yaml <<YAML
api:
  listen: ":1984"
  static_dir: "/www"
  username: "$APP_USER"
  password: "$APP_PASS"

rtsp:
  listen: ""

webrtc:
  listen: ":8556"
  candidates:
    - stun:8556
  ice_servers:
    - urls: [ "stun:stun.l.google.com:19302" ]

streams:
$STREAMS
YAML
chmod 600 neolink.toml go2rtc.yaml

docker compose pull
docker compose up -d
IP=$(hostname -I 2>/dev/null | awk '{print $1}'); IP=${IP:-$(ipconfig getifaddr en0 2>/dev/null)}
echo
echo "✅ C'est lancé ! Ouvrez : http://${IP:-localhost}:8080"
echo "   Journal de connexion aux caméras (Ctrl+C pour quitter) :"
docker logs -f neolink
