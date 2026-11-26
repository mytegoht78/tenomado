// 手のひらの窓: 自分のまわりに和室があり、スマホを向けたところだけが見える。
// 目は部屋の真ん中で動かないとみなし、スマホの向きと「スマホから見た目の位置」で窓（画面）を描く。
import * as THREE from 'three';
import { createTracker } from './track.js';
import { buildRoom } from './room.js';
import { createWalk } from './walk.js';

THREE.ColorManagement.legacyMode = false;
const $ = id => document.getElementById(id);
const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

/* ---------- 設定（この端末に保存） ---------- */
const KEY = 'tenomado.v1';
const DEF = {
  cmPerPx: mobile ? 2.54 / 160 : 34 / Math.max(800, screen.width || 1440),
  dDefault: mobile ? 10 : 30,   // 見える広さ（目と画面の距離に相当。小さいほど広い）
  outside: 'garden', showRoom: true, photoYaw: 0, seenIntro: false,
};
const st = { ...DEF };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 保存なしで動く */ }
let saveT = 0;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 保存できなくても動く */ } }, 300); };

let W = 6, H = 13;
const env = () => ({ W, H, mobile, dDefault: st.dDefault });

/* ---------- お知らせ ---------- */
const toast = $('toast');
let toastT = 0;
function say(msg, sticky = false) {
  toast.textContent = msg; toast.classList.add('on');
  clearTimeout(toastT);
  if (!sticky) toastT = setTimeout(() => toast.classList.remove('on'), Math.max(2600, msg.length * 110));
}

/* ---------- 描画 ---------- */
const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera();
const dolly = new THREE.Group();      // 歩くモードでカメラを載せる台（ふだんは何もしない）
dolly.add(cam); scene.add(dolly);
const R = buildRoom({ mobile });
scene.add(R.root);

const video = $('cam');
const tr = createTracker({ env, video, say, onChange: syncUI });
const walk = createWalk({ renderer, scene, cam, dolly, R, view: () => ({ W, H, d: st.dDefault }), say, overlay: $('arUI'), onState: syncWalk, restore: () => applyView() });

function applyView() {
  const photo = st.outside === 'photo' && R.photo.material.map;
  R.photo.visible = !!photo;
  R.outside.visible = !photo;
  R.room.visible = st.showRoom;
  R.photo.rotation.y = st.photoYaw * Math.PI / 180;
  scene.background = photo ? new THREE.Color('#000') : R.background;
  scene.fog = photo ? null : R.fog;
  syncUI();
}

function layout() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  W = innerWidth * st.cmPerPx; H = innerHeight * st.cmPerPx;
  $('rW').value = W.toFixed(1); $('rWO').textContent = `${W.toFixed(1)} cm`;
}
addEventListener('resize', layout);
if (screen.orientation) screen.orientation.addEventListener('change', layout);

function render(q, h) {
  // 目は部屋の中心(0,0,0)。カメラの向き＝画面の向き。画面は目から見て h の反対側にある窓
  cam.position.set(0, 0, 0);
  cam.quaternion.copy(q);
  cam.updateMatrixWorld();
  const n = cam.near = 0.5, f = cam.far = 20000, k = n / Math.max(4, h.z);
  cam.projectionMatrix.makePerspective((-W / 2 - h.x) * k, (W / 2 - h.x) * k, (H / 2 - h.y) * k, (-H / 2 - h.y) * k, n, f);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  renderer.render(scene, cam);
}

/* ---------- 360°写真 ---------- */
function loadPhoto(file) {
  if (!file || !file.type.startsWith('image/')) { say('画像ファイルを選んでください。'); return; }
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    URL.revokeObjectURL(url);
    const ratio = img.naturalWidth / img.naturalHeight;
    const maxW = Math.min(renderer.capabilities.maxTextureSize, mobile ? 4096 : 8192);
    const w = Math.min(maxW, img.naturalWidth), h = Math.round(w / 2);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    R.setPhoto(t);
    st.outside = 'photo'; save(); applyView();
    say(Math.abs(ratio - 2) > 0.08 ? '横:縦が2:1の写真ではないので、ゆがんで見えるかもしれません。' : '360°写真を外の景色にしました。「写真の向き」で回せます。');
  };
  img.onerror = () => { URL.revokeObjectURL(url); say('この画像は読み込めませんでした。'); };
  img.src = url;
}
$('photoFile').addEventListener('change', e => { loadPhoto(e.target.files[0]); e.target.value = ''; });

/* ---------- 画面の点灯を保つ（見回している間に暗くならないように） ---------- */
let wake = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && !wake && !document.hidden) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); } } catch (e) { /* 使えなくても動く */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.seenIntro) keepAwake(); });

/* ---------- UI ---------- */
function syncUI() {
  $('faceBtn').setAttribute('aria-pressed', String(tr.faceOn));
  document.querySelectorAll('#outSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.outside)));
  $('photoBox').hidden = st.outside !== 'photo';
  $('roomSw').setAttribute('aria-checked', String(st.showRoom));
  $('rYaw').value = st.photoYaw; $('rYawO').textContent = `${st.photoYaw}°`;
  $('rD').value = st.dDefault; $('rDO').textContent = `${st.dDefault} cm相当`;
  $('howto').textContent = tr.sensor
    ? 'スマホを向けた方向の部屋が見えます。1本指で横になぞると部屋が回り、2回タップで今の向きが正面になります。カメラを使うときは、使い始めた（または正面を押した）ときの顔との距離で「見える広さ」の設定どおりに見え、そこから近づけると広く、離すと狭くなります。'
    : 'この端末には傾きセンサーがないので、ドラッグで見回し、ホイールで窓との距離を変えます。';
}

const sheet = $('sheet');
setInterval(() => { $('faceBtn').classList.toggle('live', tr.faceActive); if (!sheet.hidden) $('faceInfo').textContent = tr.faceInfo; }, 300);
const openSheet = () => { sheet.hidden = !sheet.hidden; $('sceneBtn').setAttribute('aria-expanded', String(!sheet.hidden)); showUI(); };
const closeSheet = () => { sheet.hidden = true; $('sceneBtn').setAttribute('aria-expanded', 'false'); };
$('sceneBtn').onclick = openSheet;
$('sheetX').onclick = closeSheet;
$('centerBtn').onclick = () => tr.recenter();
$('faceBtn').onclick = () => { if (tr.faceOn) tr.stopFace(); else tr.startFace(); syncUI(); };
$('fsBtn').onclick = () => { const d = document; (d.fullscreenElement ? d.exitFullscreen() : d.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => say('全画面にできませんでした。')); };
document.querySelectorAll('#outSeg button').forEach(b => b.onclick = () => {
  if (b.dataset.v === 'photo' && !R.photo.material.map) { $('photoFile').click(); return; }
  st.outside = b.dataset.v; save(); applyView();
});
$('roomSw').onclick = () => { st.showRoom = !st.showRoom; save(); applyView(); };
$('rYaw').addEventListener('input', e => { st.photoYaw = +e.target.value; save(); applyView(); });
$('rD').addEventListener('input', e => { st.dDefault = +e.target.value; save(); syncUI(); });
$('rW').min = mobile ? 4 : 15; $('rW').max = mobile ? 20 : 120;
$('rW').addEventListener('input', e => { st.cmPerPx = +e.target.value / innerWidth; save(); layout(); });
$('resetBtn').onclick = () => { st.cmPerPx = DEF.cmPerPx; st.dDefault = DEF.dDefault; save(); layout(); syncUI(); say('調整を初期値に戻しました'); };

let hideT = 0;
function showUI(ms = 4500) {
  document.body.classList.remove('ui-hidden');
  clearTimeout(hideT);
  hideT = setTimeout(() => { if (sheet.hidden) document.body.classList.add('ui-hidden'); }, ms);
}

/* ---------- 指・マウス ---------- */
const ptrs = new Map();
let pinch = null, lastTap = 0;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
  if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), z0: tr.getDistance() }; }
});
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (pinch && ptrs.size >= 2) { const [a, b] = [...ptrs.values()]; tr.setDistance(pinch.z0 * pinch.d0 / Math.max(10, Math.hypot(a.x - b.x, a.y - b.y))); }
  else if (ptrs.size === 1) tr.drag(dx, dy);
});
function endPtr(e) {
  const p = ptrs.get(e.pointerId); if (!p) return;
  ptrs.delete(e.pointerId);
  if (ptrs.size < 2) pinch = null;
  if (e.type === 'pointerup' && Math.hypot(p.x - p.sx, p.y - p.sy) < 10 && performance.now() - p.t < 350) {
    if (!sheet.hidden) { closeSheet(); return; }
    const now = performance.now();
    if (now - lastTap < 320) { tr.recenter(); lastTap = 0; return; }
    lastTap = now;
    if (document.body.classList.contains('ui-hidden')) showUI(); else document.body.classList.add('ui-hidden');
  }
}
canvas.addEventListener('pointerup', endPtr);
canvas.addEventListener('pointercancel', endPtr);
canvas.addEventListener('wheel', e => { e.preventDefault(); tr.setDistance(tr.getDistance() * (1 + Math.sign(e.deltaY) * 0.08)); }, { passive: false });
addEventListener('keydown', e => { if (e.key === 'c' || e.key === 'C') tr.recenter(); });

/* ---------- 歩いて入る（外カメラ・WebXR） ---------- */
function syncWalk() {
  $('passBtn').setAttribute('aria-pressed', String(walk.pass));
  $('passBtn').querySelector('span').textContent = walk.pass ? '部屋に戻る' : '現実を見る';
  $('dock').hidden = walk.active;
  // 歩くモード中は重ねて表示する部分（arUI）の中しか見えないので、お知らせもそこへ移す
  if (walk.active && toast.parentNode !== $('arUI')) $('arUI').prepend(toast);
  if (!walk.active && toast.parentNode !== document.body) document.body.append(toast);
}
walk.supported().then(ok => { $('walkBtn').hidden = !ok; $('walkNote').hidden = ok; });
$('walkBtn').onclick = () => { closeSheet(); $('walkIntro').hidden = false; };
$('walkNo').onclick = () => { $('walkIntro').hidden = true; };
$('walkGo').onclick = async () => {
  $('walkIntro').hidden = true;
  if (tr.faceOn) tr.stopFace();       // 内カメラと外カメラは同時に使えない
  await walk.start();
};
$('passBtn').onclick = () => walk.setPass(!walk.pass);
$('arCenterBtn').onclick = () => walk.recenter();
$('arEndBtn').onclick = () => walk.end();

/* ---------- はじめの案内 ---------- */
function begin(withCam) {
  $('intro').hidden = true; st.seenIntro = true; save();
  keepAwake(); showUI();
  if (withCam) tr.startFace();
  else say(tr.sensor ? 'スマホを持ったまま、ぐるりと見回してください' : 'ドラッグで見回せます');
  tr.recenter(true);
}
$('introGo').onclick = () => begin(false);
$('introCam').onclick = () => begin(true);
$('helpBtn').onclick = () => { closeSheet(); $('intro').hidden = false; };

/* ---------- 開始 ---------- */
if (location.protocol === 'file:') say('このファイルを直接開くとカメラが使えません。start.bat から起動してください。', true);
layout();
applyView();
$('intro').hidden = false;    // 毎回、持ち方の案内から始める（その時の向きを正面にするため）

const clock = new THREE.Clock();
let elapsed = 0;
renderer.setAnimationLoop(t => {
  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;
  R.update(dt, elapsed);
  if (walk.active) { walk.frame(); renderer.render(scene, cam); return; }
  const { q, h } = tr.update(t, dt);
  render(q, h);
});
