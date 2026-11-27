# Mes Caméras — app perso pour caméras Reolink 4G

Une app web légère, installable sur le téléphone, pour voir vos caméras Reolink 4G
sans passer par l'app officielle.

```
Caméras 4G ──(P2P Reolink, UID)──> Neolink ──RTSP──> go2rtc ──WebRTC──> App (téléphone / PC)
```

- **Neolink** se connecte aux caméras par leur UID, comme l'app officielle (indispensable en 4G : pas d'IP joignable).
- **go2rtc** transforme le flux en WebRTC (direct, faible latence) et sert l'app.
- **L'app** (`web/`) : liste des caméras, direct SD/HD, plein écran, capture photo, son.

Pour économiser batterie et forfait 4G, l'app ne réveille jamais les caméras d'elle-même :
le flux démarre quand vous ouvrez une caméra et s'arrête quand vous la fermez ou quittez l'app.
Les aperçus se rafraîchissent seulement avec le bouton ⟳.

## 1. Ce qu'il faut

- Une machine **allumée en permanence** avec Docker : Raspberry Pi 4/5, PC, NAS (Synology, etc.) ou petit serveur en ligne.
- Pour chaque caméra : son **UID** et son **mot de passe**.
  UID : app Reolink → caméra → ⚙️ Paramètres → Infos de l'appareil (UID, 16 caractères).

## 2. Installation

**Le plus simple : le script automatique.** Il pose les questions (UID, mot de passe…), crée la configuration et lance tout.

- Mac / Linux / Raspberry Pi : `./installer.sh`
- Windows (PowerShell) : clic droit sur `installer.ps1` → « Exécuter avec PowerShell »

**Ou à la main :**

```bash
git clone <ce dépôt> && cd <dépôt>/cameras
cp neolink.example.toml neolink.toml
cp go2rtc.example.yaml go2rtc.yaml
```

1. Dans `neolink.toml` : un bloc `[[cameras]]` par caméra (nom, mot de passe, UID). Gardez `discovery = "cellular"`.
2. Dans `go2rtc.yaml` :
   - changez `username` / `password` (accès à l'app),
   - pour chaque caméra, deux lignes `nom` et `nom_sd` avec **le même nom** que dans `neolink.toml`.
3. Lancez :

```bash
docker compose up -d
```

4. Ouvrez `http://IP-DE-LA-MACHINE:8080` → identifiant/mot de passe → vos caméras.

Ces deux fichiers contiennent vos mots de passe : ils sont exclus de git (`.gitignore`).

## 3. Accès depuis l'extérieur (recommandé : Tailscale)

Ne pas ouvrir de port sur votre box. Le plus simple et le plus sûr :

1. Installez [Tailscale](https://tailscale.com) (gratuit) sur la machine **et** sur votre téléphone, même compte.
2. Sur la machine, pour avoir une adresse HTTPS (nécessaire pour installer l'app) :
   ```bash
   sudo tailscale serve --bg 8080
   ```
3. Sur le téléphone, ouvrez l'adresse `https://<machine>.<votre-tailnet>.ts.net` affichée par la commande.

## 4. Installer l'app sur le téléphone

- **iPhone** (Safari) : Partager → « Sur l'écran d'accueil ».
- **Android** (Chrome) : menu ⋮ → « Installer l'application ».

## 5. Dépannage

| Problème | Solution |
|---|---|
| « Caméra injoignable » | Normal si la caméra dort profondément ou capte mal : réessayez. Vérifiez UID/mot de passe : `docker logs neolink`. |
| Premier affichage lent (5-20 s) | Temps de réveil de la caméra 4G, inévitable. Ensuite le flux est fluide. |
| Image en SD seulement | Bouton **SD/HD** en haut. La HD consomme plus de data 4G. |
| Écran noir mais « connecté » | Caméra en H.265 (certains modèles 4K) : lisible sur Safari, pas toujours sur Chrome. Utilisez le flux SD (H.264). |
| La caméra ne se connecte jamais | Neolink n'accepte souvent qu'une connexion à la fois : fermez l'app officielle. |
| Mise à jour | `docker compose pull && docker compose up -d` |

L'app officielle Reolink reste utile pour les réglages de la caméra et les notifications.
