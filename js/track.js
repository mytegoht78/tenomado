// スマホの向き（ジャイロ）と、スマホから見た目の位置（インカメラ）を測る。
// 目は部屋の中で動かないとみなし、スマホの向き q と「画面から見た目の位置」h だけで窓を描く。
import * as THREE from 'three';

const abs = p => new URL(p, location.href).href;
const MP_URL = abs('vendor/mp/vision_bundle.mjs');
const MP_WASM = abs('vendor/mp/wasm');
const FACE_MODEL = abs('vendor/mp/face_landmarker.task');
const EYE_GAP_CM = 6.3;
const LOST_MS = 1000;

export function createTracker({ env, video, say, onChange }) {
  // env(): { W, H, mobile, dDefault }
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const raw = new THREE.Quaternion();       // 端末の向き（センサーの座標）
  const yawFix = new THREE.Quaternion();    // 「最初に向いた方向」を正面(-z)にする補正
  const q = new THREE.Quaternion();         // 部屋の中での画面の向き
  const sensor = { available: false, have: false, angle: 0 };
  const manual = { yaw: 0, pitch: 0, d: null };   // PCなどセンサーがないとき
  const face = { on: false, starting: false, lm: null, lastT: -1, last: 0, rel: new THREE.Vector3(0, 0, 30), off: { x: 0, y: 0 }, cal: null, samples: [], raw: 0 };
  const h = new THREE.Vector3(0, 0, 30);    // 画面中心から見た目の位置（cm, 画面の座標）

  /* ---------- 向き ---------- */
  const eul = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5));
  const toRad = Math.PI / 180;
  const screenAngle = () => {
    const a = (screen.orientation && typeof screen.orientation.angle === 'number') ? screen.orientation.angle : (window.orientation || 0);
    return ((a % 360) + 360) % 360;
  };
  addEventListener('deviceorientation', e => {
    if (e.beta == null || e.gamma == null) return;
    const ang = screenAngle();
    eul.set(e.beta * toRad, (e.alpha || 0) * toRad, -e.gamma * toRad, 'YXZ');
    raw.setFromEuler(eul).multiply(q1).multiply(q0.setFromAxisAngle(Z, -ang * toRad));
    if (!sensor.available) { sensor.available = true; onChange && onChange('sensor'); }
    if (!sensor.have) { sensor.have = true; recenter(true); }
    sensor.angle = ang;
  });

  // いまスマホを向けている方向（水平成分）を、部屋の正面（庭の方向）にする
  const v = new THREE.Vector3();
  function recenter(silent) {
    if (sensor.have) {
      v.set(0, 0, -1).applyQuaternion(raw);
      if (Math.hypot(v.x, v.z) < 0.25) v.set(0, 1, 0).applyQuaternion(raw);   // 真上・真下を向いているときは画面の上方向で決める
      const yaw = Math.atan2(-v.x, -v.z);
      yawFix.setFromAxisAngle(Y, -yaw);
    } else { manual.yaw = 0; manual.pitch = 0; }
    if (faceActive()) { face.cal = null; face.samples = []; }    // 距離の基準も今の位置で取り直す
    if (!silent) say(faceActive() ? 'いまの向きを正面に、いまの距離を基準にしました。' : 'いま向いている方向を正面にしました。');
  }

  // センサーがないとき（PC）: ドラッグで見回す
  // センサーがあるときは横方向だけ（座ったまま後ろを見たいときに部屋を回す）
  const qy = new THREE.Quaternion();
  function drag(dx, dy) {
    if (sensor.have) { yawFix.premultiply(qy.setFromAxisAngle(Y, dx * 0.004)); return; }
    manual.yaw += dx * 0.004;
    manual.pitch = Math.max(-1.45, Math.min(1.45, manual.pitch + dy * 0.004));
  }
  function setDistance(d) { manual.d = Math.max(8, Math.min(80, d)); }
  function getDistance() { return manual.d ?? env().dDefault; }

  /* ---------- 顔 ---------- */
  function camOffset() {
    const { W, H, mobile } = env();
    if (!mobile) return { x: 0, y: H / 2 + 1 };
    const m = 0.6;
    switch (screenAngle()) {
      case 90: return { x: -W / 2 - m, y: 0 };
      case 270: return { x: W / 2 + m, y: 0 };
      case 180: return { x: 0, y: -H / 2 - m };
      default: return { x: 0, y: H / 2 + m };
    }
  }
  let token = null;
  async function startFace() {
    if (face.on || face.starting) return;
    face.starting = true; onChange && onChange('face');
    const mine = {}; token = mine;
    const gone = () => token !== mine;
    try {
      say('カメラの使用を許可してください…', true);
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
      if (gone()) { s.getTracks().forEach(t => t.stop()); return; }
      video.srcObject = s; face.lastT = -1;
      if (document.hidden) { stopFace('hidden'); return; }
      await video.play();
      if (gone()) return;
      if (!face.lm) {
        say('顔の検出を準備中…', true);
        const V = await import(MP_URL);
        const fileset = await V.FilesetResolver.forVisionTasks(MP_WASM);
        const opts = d => ({ baseOptions: { modelAssetPath: FACE_MODEL, delegate: d }, runningMode: 'VIDEO', numFaces: 1 });
        let lm = null;
        if (env().mobile) { try { lm = await V.FaceLandmarker.createFromOptions(fileset, opts('GPU')); } catch (e) { lm = null; } }
        face.lm = lm || await V.FaceLandmarker.createFromOptions(fileset, opts('CPU'));
      }
      if (gone()) return;
      face.on = true; face.starting = false; face.cal = null; face.samples = [];
      say('スマホを顔に近づけたり離したりしてみてください。');
      onChange && onChange('face');
    } catch (err) {
      if (gone()) return;
      console.error(err);
      release();
      face.starting = false; onChange && onChange('face');
      const known = { NotAllowedError: 'カメラが許可されていません。アドレスバーのカメラの表示から許可してください。', NotFoundError: 'カメラが見つかりません。', NotReadableError: 'カメラを別のアプリが使っています。' };
      say(known[err && err.name] || `カメラを始められませんでした（${(err && err.name) || 'Error'}）。`);
    }
  }
  function release() {
    if (video.srcObject) video.srcObject.getTracks().forEach(t => t.stop());
    video.srcObject = null;
  }
  function stopFace(why) {
    token = null;
    const was = face.on || face.starting;
    face.on = false; face.starting = false;
    release();
    if (was && why === 'hidden') say('画面を離れたので、カメラを止めました。');
    onChange && onChange('face');
  }
  // 別のタブやアプリに移ったら、カメラをつけたままにしない（戻っても自動では再開しない）
  document.addEventListener('visibilitychange', () => { if (document.hidden && (face.on || face.starting)) stopFace('hidden'); });
  addEventListener('pagehide', () => { if (face.on || face.starting) stopFace('hidden'); });

  function trackFace(t) {
    if (!face.on || !face.lm || video.readyState < 2 || video.currentTime === face.lastT) return;
    face.lastT = video.currentTime;
    let res; try { res = face.lm.detectForVideo(video, t); } catch (e) { return; }
    const lm = res.faceLandmarks && res.faceLandmarks[0];
    if (!lm) return;
    face.last = t;
    const L = lm[468] || lm[33], R = lm[473] || lm[263];
    const vw = video.videoWidth, vh = video.videoHeight;
    const gap = Math.hypot((R.x - L.x) * vw, (R.y - L.y) * vh);
    if (gap < 4) return;
    const fpx = (Math.max(vw, vh) / 2) / Math.tan((env().mobile ? 68 : 63) * Math.PI / 360);
    const dist = Math.min(100, Math.max(8, fpx * (lm[468] ? EYE_GAP_CM : 9.0) / gap));
    const cxn = (L.x + R.x) / 2 - 0.5, cyn = (L.y + R.y) / 2 - 0.5;
    face.rel.set(-(cxn * vw) / fpx * dist, -(cyn * vh) / fpx * dist, dist);   // カメラから見た目の位置
    face.off = camOffset(); face.raw = dist;
    // 距離の推定は機種（カメラの画角）や人（目の間隔）でずれるので、
    // 最初の数回の平均を「カメラなしのときの距離」に合わせる倍率を決める
    if (face.cal == null) {
      face.samples.push(dist);
      if (face.samples.length >= 10) {
        const m = face.samples.slice().sort((a, b) => a - b)[5];
        face.cal = env().dDefault / m;
        say('いまの距離を基準にしました。近づけると広く、離すと狭く見えます。');
      }
    }
  }
  const faceActive = () => face.on && performance.now() - face.last < LOST_MS;

  /* ---------- 毎フレーム ---------- */
  const tgt = new THREE.Vector3(), qm = new THREE.Quaternion();
  function update(t, dt) {
    trackFace(t);
    if (faceActive() && face.cal != null) tgt.copy(face.rel).multiplyScalar(face.cal).add(v.set(face.off.x, face.off.y, 0));
    else tgt.set(0, 0, getDistance());
    const a = (faceActive() && face.cal != null) ? 0.35 : Math.min(1, dt * 4);
    h.lerp(tgt, a);
    if (sensor.have) q.copy(yawFix).multiply(raw);
    else q.setFromEuler(eul.set(manual.pitch, manual.yaw, 0, 'YXZ'));
    return { q, h };
  }

  return {
    update, recenter, drag, setDistance, getDistance, startFace, stopFace,
    get sensor() { return sensor.available; }, get faceOn() { return face.on || face.starting; }, get faceActive() { return faceActive(); },
    get faceInfo() { return faceActive() ? `カメラの推定 ${face.raw.toFixed(0)} cm → 使用 ${(face.raw * (face.cal || 1)).toFixed(0)} cm` : ''; },
  };
}
