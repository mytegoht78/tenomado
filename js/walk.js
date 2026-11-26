// 歩いて入る: 外カメラと ARCore（WebXR の immersive-ar）でスマホの位置を測り、空間の中を実際に歩けるようにする。
// 空間は cm、WebXR は m なので、カメラを100倍した台（dolly）に載せて単位をそろえる。
// 空間の種類: 'cover' は外カメラの映像を空間で覆い隠す（「現実を見る」で映像を出せる）。
//             'pass' は外カメラの映像の上に空間の一部（生き物など）を重ねる。

export function createWalk({ renderer, scene, cam, dolly, space, view, say, overlay, onState, restore }) {
  let session = null, floor = false, pass = false, S = null, lights = [], points = [], sprites = [], fogNear = 0, fogFar = 0;

  async function supported() {
    try { return !!(navigator.xr && await navigator.xr.isSessionSupported('immersive-ar')); } catch (e) { return false; }
  }

  function setPass(on) {
    pass = on;
    if (S) S.root.visible = !on;
    restore(); scaleFog();
    onState && onState();
  }
  // 霧と電灯の届く距離は「見た目の座標」で計算されるので、100分の1にする
  function scaleFog() { if (scene.fog && scene.fog.isFog) { scene.fog.near = fogNear / 100; scene.fog.far = fogFar / 100; } }
  function unscaleFog() { if (S && S.fog && S.fog.isFog) { S.fog.near = fogNear; S.fog.far = fogFar; } }

  async function start() {
    if (session) return;
    S = space();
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
      lights = []; S.root.traverse(o => { if (o.isPointLight || o.isSpotLight) lights.push([o, o.distance]); });
      fogNear = S.fog ? S.fog.near : 0; fogFar = S.fog ? S.fog.far : 0;
      // 床の高さ: local-floor なら y=0 が床。なければスマホを床から約125cmで構えているとみなす
      dolly.scale.setScalar(100);
      dolly.rotation.set(0, 0, 0);
      dolly.position.set(0, floor ? S.floorY : S.floorY + 125, 0);
      cam.near = 0.01; cam.far = 200;
      lights.forEach(([l, d]) => { l.distance = d / 100; });
      // 泡や粒（Points）の大きさも見た目の座標で決まるので、そのままだと100倍に見える
      points = []; S.root.traverse(o => { const m = o.isPoints && o.material; if (m && m.sizeAttenuation && !points.some(([x]) => x === m)) points.push([m, m.size]); });
      points.forEach(([m, sz]) => { m.size = sz / 100; });
      // 板状の光（Sprite）も同じ。大きさを100分の1にしないと、クラゲの光などが画面いっぱいに広がる
      sprites = []; S.root.traverse(o => { if (o.isSprite) { sprites.push([o, o.scale.clone()]); o.scale.multiplyScalar(0.01); } });
      pass = false; S.root.visible = true;
      S.onAR && S.onAR(true);
      restore(); scaleFog();
      overlay.hidden = false;
      onState && onState();
      const est = floor ? '' : '（床の高さは推定です）';
      say(S.ar === 'pass' ? `まわりを見回してみてください${est}。` : `空間の中です${est}。ゆっくり歩いてみてください。`);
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
    points.forEach(([m, sz]) => { m.size = sz; }); points = [];
    sprites.forEach(([o, sc]) => o.scale.copy(sc)); sprites = [];
    if (S) { S.root.visible = true; S.onAR && S.onAR(false); }
    unscaleFog(); pass = false; restore();
    overlay.hidden = true;
    onState && onState();
    say('歩くモードを終えました。');
  }
  function end() { if (session) session.end().catch(() => {}); }

  // いま立っている場所を空間の真ん中に、向いている方向を正面にする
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
    say('いまの場所を真ん中にしました。');
  }

  // 毎フレーム: 「見える広さ」の設定に合わせて画角を作り直す（外カメラの画角より優先）
  // 現実の映像に重ねる空間では、映像とずれないよう外カメラの画角のまま
  function frame() {
    if (pass || (S && S.ar === 'pass')) return;
    const c = renderer.xr.getCamera().cameras[0];
    if (!c) return;
    const { W, H, d } = view(), n = 0.01, k = n / Math.max(3, d);
    c.projectionMatrix.makePerspective(-W / 2 * k, W / 2 * k, H / 2 * k, -H / 2 * k, n, 200);
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  const viewCam = () => renderer.xr.getCamera().cameras[0] || null;

  return { supported, start, end, recenter, frame, setPass, viewCam, get active() { return !!session; }, get pass() { return pass; }, get space() { return S; } };
}
