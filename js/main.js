// 異空間カメラ: 自分のまわりに別の空間があり、スマホを向けたところだけが見える。
// 目は空間の真ん中で動かないとみなし、スマホの向きと「スマホから見た目の位置」で窓（画面）を描く。
import * as THREE from 'three';
import { createTracker } from './track.js';
import { createWalk } from './walk.js';
import { createAudio } from './audio.js';
import * as washitsu from './spaces/washitsu.js';
import * as aquarium from './spaces/aquarium.js';
import * as classroom from './spaces/classroom.js';

THREE.ColorManagement.legacyMode = false;
const $ = id => document.getElementById(id);
const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/i.test(navigator.userAgent);
const SPACES = { washitsu, aquarium, classroom };

/* ---------- 設定（この端末に保存） ---------- */
const KEY = 'tenomado.v1';
const DEF = {
  cmPerPx: mobile ? 2.54 / 160 : 34 / Math.max(800, screen.width || 1440),
  dDefault: mobile ? 10 : 30,   // 見える広さ（目と画面の距離に相当。小さいほど広い）
  outside: 'garden', showRoom: true, photoYaw: 0, seenIntro: false,
  space: 'washitsu', sound: true, vol: 0.7,
};
const st = { ...DEF };
try { Object.assign(st, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 保存なしで動く */ }
if (!SPACES[st.space]) st.space = 'washitsu';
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
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setClearColor(0x000000, 0);   // AR で背景を消したとき、外カメラの映像が透けて見えるように
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const cam = new THREE.PerspectiveCamera();
const dolly = new THREE.Group();      // 歩くモードでカメラを載せる台（ふだんは何もしない）
dolly.add(cam); scene.add(dolly);
const audio = createAudio(cam);
audio.on = st.sound; audio.vol = st.vol;

/* ---------- 空間（はじめて選んだときに作り、あとは使い回す） ---------- */
const built = {};
function getSpace(id) {
  if (!built[id]) built[id] = SPACES[id].build({ mobile, say });
  return built[id];
}
let cur = getSpace(st.space);
scene.add(cur.root);
let started = false;
function ensureSound(S) { if (audio.ctx && !S.soundOn) { S.sound(audio); S.soundOn = true; } }
function switchSpace(id) {
  if (walk.active || !SPACES[id]) return;
  if (cur.id !== id) {
    let next;
    try { next = getSpace(id); } catch (err) { console.error(err); say('この空間を開けませんでした。'); return; }
    cur.leave && cur.leave();
    scene.remove(cur.root);
    cur = next;
    scene.add(cur.root);
    st.space = id; save();
  }
  if (started) { ensureSound(cur); cur.enter && cur.enter(); }
  applyView();
}

const video = $('cam');
const tr = createTracker({ env, video, say, onChange: syncUI });
const walk = createWalk({ renderer, scene, cam, dolly, space: () => cur, view: () => ({ W, H, d: st.dDefault }), say, overlay: $('arUI'), onState: syncWalk, restore: () => applyView() });

function applyView() {
  let bg = cur.background, fog = cur.fog;
  if (cur.id === 'washitsu') {
    const R = cur.R, photo = st.outside === 'photo' && R.photo.material.map;
    R.photo.visible = !!photo;
    R.outside.visible = !photo;
    R.room.visible = st.showRoom;
    R.photo.rotation.y = st.photoYaw * Math.PI / 180;
    if (photo) { bg = new THREE.Color('#000'); fog = null; }
  }
  // 歩くモードで現実の映像を見せるときは、背景を透明にする
  if (walk.active && (walk.pass || cur.ar === 'pass')) { bg = null; fog = null; }
  scene.background = bg;
  scene.fog = fog;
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

function placeCam(q, h) {
  // 目は空間の中心(0,0,0)。カメラの向き＝画面の向き。画面は目から見て h の反対側にある窓
  cam.position.set(0, 0, 0);
  cam.quaternion.copy(q);
  cam.updateMatrixWorld();
  const n = cam.near = 0.5, f = cam.far = 20000, k = n / Math.max(4, h.z);
  cam.projectionMatrix.makePerspective((-W / 2 - h.x) * k, (W / 2 - h.x) * k, (H / 2 - h.y) * k, (-H / 2 - h.y) * k, n, f);
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}

/* ---------- 360°写真（和室の外の景色） ---------- */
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
    getSpace('washitsu').R.setPhoto(t);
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
const isPass = () => cur.ar === 'pass';
function syncUI() {
  $('faceBtn').setAttribute('aria-pressed', String(tr.faceOn));
  document.querySelectorAll('#spaceList button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === cur.id)));
  $('washitsuOpts').hidden = cur.id !== 'washitsu';
  document.querySelectorAll('#outSeg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === st.outside)));
  $('photoBox').hidden = st.outside !== 'photo';
  $('roomSw').setAttribute('aria-checked', String(st.showRoom));
  $('soundSw').setAttribute('aria-checked', String(st.sound));
  $('rVol').value = Math.round(st.vol * 100); $('rVolO').textContent = `${Math.round(st.vol * 100)}`;
  $('rYaw').value = st.photoYaw; $('rYawO').textContent = `${st.photoYaw}°`;
  $('rD').value = st.dDefault; $('rDO').textContent = `${st.dDefault} cm相当`;
  $('walkBtn').querySelector('span').textContent = isPass() ? '現実に重ねる' : '歩く';
  $('howto').textContent = tr.sensor
    ? 'スマホを向けた方向の空間が見えます。1本指で横になぞると空間が回り、2回タップで今の向きが正面になります。カメラを使うときは、使い始めた（または正面を押した）ときの顔との距離で「見える広さ」の設定どおりに見え、そこから近づけると広く、離すと狭くなります。'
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
document.querySelectorAll('#spaceList button').forEach(b => b.onclick = () => { switchSpace(b.dataset.v); closeSheet(); });
document.querySelectorAll('#outSeg button').forEach(b => b.onclick = () => {
  if (b.dataset.v === 'photo' && !getSpace('washitsu').R.photo.material.map) { $('photoFile').click(); return; }
  st.outside = b.dataset.v; save(); applyView();
});
$('roomSw').onclick = () => { st.showRoom = !st.showRoom; save(); applyView(); };
$('soundSw').onclick = () => { st.sound = !st.sound; audio.on = st.sound; save(); syncUI(); };
$('rVol').addEventListener('input', e => { st.vol = +e.target.value / 100; audio.vol = st.vol; save(); syncUI(); });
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

/* ---------- 歩く・現実に重ねる（外カメラ・WebXR） ---------- */
const WALK_TEXT = {
  cover: {
    title: '歩いて空間に入る',
    items: [
      '外カメラで位置を測り、実際に歩くと空間の中を移動できます。',
      '画面は空間で覆われ、<b>まわりの現実は見えません</b>。家具や段差のない、広い場所でゆっくり歩いてください。',
      '困ったら下の「現実を見る」で、いつでも外カメラの映像に切り替えられます。',
      'はじめに立っている場所が真ん中、向いている方向が正面になります。',
    ],
  },
  pass: {
    title: '現実に重ねる',
    items: [
      '外カメラの映像の上に、生き物が浮かびます。見上げたり、近づいたりしてみてください。',
      'まわりは見えていますが、画面を見ながら歩くときは足もとに気をつけてください。',
      'はじめに立っている場所が真ん中になります。',
    ],
  },
};
function syncWalk() {
  $('passBtn').hidden = isPass();
  $('passBtn').setAttribute('aria-pressed', String(walk.pass));
  $('passBtn').querySelector('span').textContent = walk.pass ? '空間に戻る' : '現実を見る';
  $('dock').hidden = walk.active;
  // 歩くモード中は重ねて表示する部分（arUI）の中しか見えないので、お知らせもそこへ移す
  if (walk.active && toast.parentNode !== $('arUI')) $('arUI').prepend(toast);
  if (!walk.active && toast.parentNode !== document.body) document.body.append(toast);
}
walk.supported().then(ok => { $('walkBtn').hidden = !ok; $('walkNote').hidden = ok; });
$('walkBtn').onclick = () => {
  closeSheet();
  const T = WALK_TEXT[cur.ar];
  $('walkTitle').textContent = T.title;
  $('walkList').innerHTML = T.items.map(s => `<li>${s}</li>`).join('');
  $('walkIntro').hidden = false;
};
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
  audio.init();                      // 音はボタンを押したときにしか始められない
  tr.recenter(true);
  if (withCam) tr.startFace();
  else say(tr.sensor ? 'スマホを持ったまま、ぐるりと見回してください' : 'ドラッグで見回せます');
  if (!started) { started = true; ensureSound(cur); cur.enter && cur.enter(); }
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
const U = { camPos: new THREE.Vector3(), camFwd: new THREE.Vector3(0, 0, -1), viewCam: null };
let elapsed = 0;
renderer.setAnimationLoop(t => {
  const dt = Math.min(clock.getDelta(), 0.1);
  elapsed += dt;
  if (walk.active) {
    walk.frame();
    U.viewCam = walk.viewCam();
  } else {
    const { q, h } = tr.update(t, dt);
    placeCam(q, h);
    U.viewCam = cam;
  }
  if (U.viewCam) {
    const e = U.viewCam.matrixWorld.elements;
    U.camPos.set(e[12], e[13], e[14]);
    U.camFwd.set(-e[8], -e[9], -e[10]).normalize();
  }
  cur.update(dt, elapsed, U);
  renderer.render(scene, cam);
});
