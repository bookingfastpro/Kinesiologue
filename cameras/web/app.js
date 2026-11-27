// Mes Caméras — client léger pour go2rtc (flux fournis par Neolink)
'use strict';

const $ = s => document.querySelector(s);
const grid = $('#grid'), viewer = $('#viewer'), video = $('#video'), statusEl = $('#status');
const WAKE_TIMEOUT = 30000; // une caméra 4G en veille peut mettre ~10-20 s à répondre

let cameras = [];        // [{ name, hd, sd }]
let current = null;      // { cam, quality, pc }

// ---------- Utilitaires ----------
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* quota / privé */ } },
};
function setStatus(text, isErr = false) {
  statusEl.hidden = !text;
  statusEl.textContent = text || '';
  statusEl.classList.toggle('err', isErr);
}
const label = n => n.replace(/[_-]+/g, ' ');

// ---------- Liste des caméras ----------
async function loadCameras() {
  try {
    const r = await fetch('api/streams', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const names = Object.keys(await r.json()).sort();
    cameras = names.filter(n => !n.endsWith('_sd')).map(n => ({
      name: n, hd: n, sd: names.includes(n + '_sd') ? n + '_sd' : n,
    }));
    renderGrid();
  } catch (e) {
    grid.innerHTML = `<p class="empty">Serveur injoignable (${e.message}). Vérifiez que go2rtc tourne.</p>`;
  }
}

function renderGrid() {
  grid.innerHTML = '';
  if (!cameras.length) {
    grid.innerHTML = '<p class="empty">Aucune caméra. Ajoutez-les dans go2rtc.yaml.</p>';
    return;
  }
  const tpl = $('#card-tpl');
  for (const cam of cameras) {
    const card = tpl.content.firstElementChild.cloneNode(true);
    card.querySelector('.name').textContent = label(cam.name);
    const img = card.querySelector('img');
    const cached = store.get('snap:' + cam.name);
    if (cached) img.src = cached;
    card.querySelector('.thumb').onclick = () => openViewer(cam);
    card.querySelector('.snapbtn').onclick = e => { e.stopPropagation(); refreshSnapshot(cam, img, e.currentTarget); };
    cam.img = img;
    grid.appendChild(card);
  }
}

// Aperçu à la demande seulement : chaque capture réveille la caméra (batterie + data 4G)
async function refreshSnapshot(cam, img, btn) {
  if (btn) { btn.disabled = true; btn.textContent = '…'; }
  try {
    const r = await fetch(`api/frame.jpeg?src=${encodeURIComponent(cam.sd)}&t=${Date.now()}`);
    if (!r.ok) throw new Error();
    const blob = await r.blob();
    const dataUrl = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
    img.src = dataUrl;
    store.set('snap:' + cam.name, dataUrl);
  } catch { /* caméra injoignable : on garde l'ancien aperçu */ }
  if (btn) { btn.disabled = false; btn.textContent = '⟳'; }
}

// ---------- Lecture WebRTC (repli MP4) ----------
async function playWebRTC(src) {
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  pc.addTransceiver('video', { direction: 'recvonly' });
  pc.addTransceiver('audio', { direction: 'recvonly' });
  const stream = new MediaStream();
  pc.ontrack = e => { stream.addTrack(e.track); video.srcObject = stream; };

  await pc.setLocalDescription(await pc.createOffer());
  await new Promise(res => {               // attendre les candidats ICE (max 2 s)
    if (pc.iceGatheringState === 'complete') return res();
    const t = setTimeout(res, 2000);
    pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); } };
  });

  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), WAKE_TIMEOUT);
  const r = await fetch(`api/webrtc?src=${encodeURIComponent(src)}`, {
    method: 'POST', body: pc.localDescription.sdp, signal: ctrl.signal,
  }).finally(() => clearTimeout(to));
  if (!r.ok) { pc.close(); throw new Error('webrtc ' + r.status); }
  await pc.setRemoteDescription({ type: 'answer', sdp: await r.text() });
  return pc;
}

function playMP4(src) {
  video.srcObject = null;
  video.src = `api/stream.mp4?src=${encodeURIComponent(src)}`;
}

function waitForPicture() {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout')), WAKE_TIMEOUT);
    video.addEventListener('playing', () => { clearTimeout(t); res(); }, { once: true });
  });
}

async function start() {
  stop();
  const { cam, quality } = current;
  const src = quality === 'hd' ? cam.hd : cam.sd;
  const token = current.token = Symbol();
  $('#quality').textContent = quality.toUpperCase();
  setStatus('Réveil de la caméra… (jusqu’à 20 s en 4G)');
  try {
    current.pc = await playWebRTC(src);
    await waitForPicture();
  } catch (e) {
    if (token !== current?.token) return;
    console.warn('WebRTC indisponible, repli MP4', e);
    stop();
    setStatus('Connexion de secours…');
    playMP4(src);
    try { await waitForPicture(); } catch {
      if (token === current?.token) setStatus('Caméra injoignable. Réessayez dans un instant.', true);
      return;
    }
  }
  if (token === current?.token) setStatus('');
}

function stop() {
  if (current?.pc) { current.pc.close(); current.pc = null; }
  video.pause();
  video.srcObject = null;
  video.removeAttribute('src');
  video.load();
}

// ---------- Visionneuse ----------
function openViewer(cam) {
  current = { cam, quality: store.get('quality') || 'sd', pc: null };
  $('#viewer-title').textContent = label(cam.name);
  viewer.hidden = false;
  video.muted = true; $('#sound').textContent = '🔇 Son';
  history.pushState({ viewer: true }, '');
  start();
}

function closeViewer() {
  stop();
  current = null;
  viewer.hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

$('#close').onclick = () => history.back();
window.addEventListener('popstate', () => { if (!viewer.hidden) closeViewer(); });

$('#quality').onclick = () => {
  current.quality = current.quality === 'sd' ? 'hd' : 'sd';
  store.set('quality', current.quality);
  start();
};

$('#sound').onclick = () => {
  video.muted = !video.muted;
  $('#sound').textContent = video.muted ? '🔇 Son' : '🔊 Son';
};

$('#fs').onclick = () => {
  const el = $('.stage');
  if (document.fullscreenElement) document.exitFullscreen();
  else if (el.requestFullscreen) el.requestFullscreen();
  else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen(); // iPhone
};

$('#snap').onclick = () => {
  if (!video.videoWidth) return;
  const c = document.createElement('canvas');
  c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0);
  const a = document.createElement('a');
  a.download = `${current.cam.name}-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`;
  a.href = c.toDataURL('image/jpeg', 0.92);
  a.click();
  if (current.cam.img) { current.cam.img.src = a.href; store.set('snap:' + current.cam.name, a.href); }
};

$('#refresh-all').onclick = () => cameras.forEach(cam => refreshSnapshot(cam, cam.img));

// Couper le flux quand l'app passe en arrière-plan (économise batterie + data 4G)
document.addEventListener('visibilitychange', () => {
  if (!current) return;
  if (document.hidden) stop(); else start();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
loadCameras();
