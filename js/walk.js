// 歩いて入る: 外カメラと ARCore（WebXR の immersive-ar）でスマホの位置を測り、和室の中を実際に歩けるようにする。
// 部屋は cm、WebXR は m なので、カメラを100倍した台（dolly）に載せて単位をそろえる。
// 外カメラの映像は部屋で覆い隠す。「現実を見る」を押すと部屋を消して映像を見せる（安全確認用）。

export function createWalk({ renderer, scene, cam, dolly, R, view, say, overlay, onState, restore }) {
  let session = null, floor = false, pass = false;
  const lights = [];
  R.root.traverse(o => { if (o.isPointLight) lights.push([o, o.distance]); });
  const fogNear = R.fog.near, fogFar = R.fog.far;

  async function supported() {
    try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch (e) { return false; }
  }

  function setPass(on) {
    pass = on;
    R.root.visible = !on;
    if (on) { scene.background = null; scene.fog = null; }
    else { restore(); scaleFog(); }
    onState && onState();
  }
  // 霧と電灯の届く距離は「見た目の座標」で計算されるので、100分の1にする
  function scaleFog() { if (scene.fog && scene.fog.isFog) { scene.fog.near = fogNear / 100; scene.fog.far = fogFar / 100; } }
  function unscaleFog() { R.fog.near = fogNear; R.fog.far = fogFar; }

  async function start() {
    if (session) return;
    try {
      const s = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['local'], optionalFeatures: ['local-floor', 'dom-overlay'], domOverlay: { root: overlay },
      });
      try { await s.requestReferenceSpace('local-floor'); floor = true; } catch (e) { floor = false; }
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType(floor ? 'local-floor' : 'local');
      await renderer.xr.setSession(s);
      session = s;
      s.addEventListener('end', onEnd);
      // 床の高さ: local-floor なら y=0 が床。なければスマホを床から約125cmで構えているとみなす
      dolly.scale.setScalar(100);
      dolly.rotation.set(0, 0, 0);
      dolly.position.set(0, floor ? -80 : 45, 0);
      cam.near = 0.01; cam.far = 200;
      lights.forEach(([l, d]) => { l.distance = d / 100; });
      pass = false; R.root.visible = true; restore(); scaleFog();
      overlay.hidden = false;
      onState && onState();
      say(floor ? '和室の中です。ゆっくり歩いてみてください。' : '和室の中です（床の高さは推定です）。ゆっくり歩いてみてください。');
    } catch (err) {
      console.error(err);
      say(`歩くモードを始められませんでした（${(err && err.name) || 'Error'}）。`);
    }
  }

  function onEnd() {
    session = null;
    renderer.xr.enabled = false;
    dolly.scale.setScalar(1); dolly.position.set(0, 0, 0); dolly.rotation.set(0, 0, 0);
    cam.near = 0.5; cam.far = 20000;
    lights.forEach(([l, d]) => { l.distance = d; });
    R.root.visible = true; unscaleFog(); restore();
    overlay.hidden = true;
    onState && onState();
    say('歩くモードを終えました。');
  }
  function end() { if (session) session.end().catch(() => {}); }

  // いま立っている場所を部屋の真ん中に、向いている方向を庭の方向にする
  function recenter() {
    const c = renderer.xr.getCamera().cameras[0];
    if (!c) return;
    const e = c.matrix.elements;                      // XR の座標（m, 台に載せる前）の姿勢
    const fx = -e[8], fz = -e[10];                     // 正面方向 (0,0,-1) を回したもの
    if (Math.hypot(fx, fz) < 0.2) { say('スマホを立てて前に向けてから押してください。'); return; }
    const yaw = Math.atan2(-fx, -fz);
    dolly.rotation.set(0, -yaw, 0);
    const c1 = Math.cos(-yaw), s1 = Math.sin(-yaw), x = e[12] * 100, z = e[14] * 100;
    dolly.position.x = -(c1 * x + s1 * z);
    dolly.position.z = -(-s1 * x + c1 * z);
    say('いまの場所を部屋の真ん中にしました。');
  }

  // 毎フレーム: 「見える広さ」の設定に合わせて画角を作り直す（外カメラの画角より優先）
  function frame() {
    if (pass) return;
    const c = renderer.xr.getCamera().cameras[0];
    if (!c) return;
    const { W, H, d } = view(), n = 0.01, k = n / Math.max(3, d);
    c.projectionMatrix.makePerspective(-W / 2 * k, W / 2 * k, H / 2 * k, -H / 2 * k, n, 200);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  return { supported, start, end, recenter, frame, setPass, get active() { return !!session; }, get pass() { return pass; } };
}
