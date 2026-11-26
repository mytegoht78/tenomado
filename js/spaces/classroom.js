// 夜の教室: 机の間の通路に立っている（目の高さ y=0、床 y=-150）。単位は cm。
// 前（最初に向いた方向, -z）: 黒板 / 左（-x）: 窓と月 / 右（+x）: 廊下 / 後ろ（+z）: ロッカー
// 「なにか」は見ている間は動かない。目を離すと、別の場所に移る（少しずつ近づいてくる）。
import * as THREE from 'three';
import { rng, canvasTex, speckle, glowTex, merger, lumpy, std } from '../util.js';

const FLOOR = -150, CEIL = 150, XW = 360, ZD = 420, HALL = 560;

export function build({ mobile, say }) {
  const rand = rng(44);
  const root = new THREE.Group();
  const anim = [];
  const camPos = new THREE.Vector3(), camFwd = new THREE.Vector3(0, 0, -1);

  /* ---------- 光（夜。月明かりと非常口の緑） ---------- */
  const amb = new THREE.HemisphereLight(0x6c7aa6, 0x3a3a48, 0.75); root.add(amb);
  const moon = new THREE.DirectionalLight(0xa9bcff, 0.95); moon.position.set(-1000, 520, -250); root.add(moon);
  const flick = new THREE.HemisphereLight(0xf2f6ff, 0x6a6a6a, 0); root.add(flick);   // 蛍光灯がまたたくとき
  const exitLight = new THREE.PointLight(0x3dff7a, 0.9, 360, 1.6); exitLight.position.set(460, CEIL - 40, -780); root.add(exitLight);

  /* ---------- テクスチャ ---------- */
  const wood = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = '#7a5a3c'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 4; i++) {   // 板
      x.fillStyle = `hsl(28, ${30 + rand() * 12}%, ${26 + rand() * 8}%)`; x.fillRect(i * w / 4 + 1, 0, w / 4 - 2, h);
      for (let k = 0; k < 40; k++) { x.strokeStyle = `rgba(40,25,10,${0.05 + rand() * 0.1})`; x.lineWidth = 1 + rand() * 2; x.beginPath(); const px = i * w / 4 + rand() * w / 4; x.moveTo(px, 0); x.lineTo(px + (rand() - 0.5) * 8, h); x.stroke(); }
      x.fillStyle = 'rgba(0,0,0,.5)'; x.fillRect(i * w / 4 + 1, rand() * h, w / 4 - 2, 2);
    }
  }, { repeat: [8, 4] });
  const plaster = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#d9d4c4'; x.fillRect(0, 0, w, h); speckle(x, w, h, 4000, ['#cfc9b8', '#e2ddcf', '#c4bead'], 2, rand, 0.6); }, { repeat: [4, 2] });
  const panel = canvasTex(512, 64, (x, w, h) => { x.fillStyle = '#8a6a48'; x.fillRect(0, 0, w, h); for (let i = 0; i < w; i += 32) { x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(i, 0, 2, h); } x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, 0, w, 3); }, { repeat: [6, 1] });
  const tile = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#e4e2da'; x.fillRect(0, 0, w, h); speckle(x, w, h, 2500, ['#b9b6ac', '#cfccc2'], 2, rand, 0.8); x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 2; x.strokeRect(0, 0, w, h); }, { repeat: [12, 14] });

  const wallMat = std(0xffffff, 1, 0, { map: plaster }), panelMat = std(0xffffff, 0.8, 0, { map: panel });
  const plane = (w, h, mat, pos, rotY = 0, rotX = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(rotX, rotY, 0); root.add(m); return m; };
  const F = y => FLOOR + y;

  /* ---------- 床・天井・壁 ---------- */
  plane(XW * 2, ZD * 2, std(0xffffff, 0.7, 0, { map: wood }), [0, FLOOR, 0], 0, -Math.PI / 2);
  plane(XW * 2, ZD * 2, std(0xffffff, 1, 0, { map: tile }), [0, CEIL, 0], 0, Math.PI / 2);
  // 前と後ろの壁（腰板＋しっくい）
  for (const [z, ry] of [[-ZD, 0], [ZD, Math.PI]]) {
    plane(XW * 2, 90, panelMat, [0, F(45), z], ry);
    plane(XW * 2, 210, wallMat, [0, F(195), z], ry);
  }
  // 左の壁（窓）: 腰壁と上の壁、柱
  plane(ZD * 2, 90, panelMat, [-XW, F(45), 0], Math.PI / 2);
  plane(ZD * 2, 40, wallMat, [-XW, F(280), 0], Math.PI / 2);
  const mg = merger();
  const box = new THREE.BoxGeometry(1, 1, 1), cylG = new THREE.CylinderGeometry(1, 1, 1, 8);
  const WZ = [-ZD, -210, 0, 210, ZD];   // 柱の位置
  WZ.forEach(z => mg.add(box, '#cfcabb', [-XW - 4, F(175), z], [0, 0, 0], [16, 170, 22]));
  for (let i = 0; i < 4; i++) {   // アルミサッシ
    const z0 = WZ[i] + 11, z1 = WZ[i + 1] - 11, zc = (z0 + z1) / 2;
    mg.add(box, '#9aa1a6', [-XW, F(92), zc], [0, 0, 0], [8, 4, z1 - z0]);
    mg.add(box, '#9aa1a6', [-XW, F(258), zc], [0, 0, 0], [8, 4, z1 - z0]);
    mg.add(box, '#9aa1a6', [-XW, F(175), zc], [0, 0, 0], [6, 166, 4]);
    mg.add(box, '#9aa1a6', [-XW, F(200), zc], [0, 0, 0], [6, 3, z1 - z0]);
  }
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x8fa2b8, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.6, depthWrite: false });
  plane(ZD * 2, 166, glassMat, [-XW, F(175), 0], Math.PI / 2);

  // 右の壁（廊下側）: 前後に引き戸、上に欄間の窓
  const D1 = [-345, -250], D2 = [250, 345];
  const hw = (z0, z1, y0, y1, mat = wallMat) => plane(z1 - z0, y1 - y0, mat, [XW, F((y0 + y1) / 2), (z0 + z1) / 2], -Math.PI / 2);
  hw(-ZD, D1[0], 0, 90, panelMat); hw(-ZD, D1[0], 90, 200);
  hw(D1[1], D2[0], 0, 90, panelMat); hw(D1[1], D2[0], 90, 200);
  hw(D2[1], ZD, 0, 90, panelMat); hw(D2[1], ZD, 90, 200);
  hw(-ZD, ZD, 270, 300);
  // 廊下側の壁は両面（廊下から見ても壁がある）
  for (const [z0, z1] of [[-ZD, D1[0]], [D1[1], D2[0]], [D2[1], ZD]]) plane(z1 - z0, 200, std(0x8f8a7e, 1), [XW + 6, F(100), (z0 + z1) / 2], Math.PI / 2);
  plane(ZD * 2, 30, std(0x8f8a7e, 1), [XW + 6, F(285), 0], Math.PI / 2);
  plane(ZD * 2, 70, glassMat, [XW, F(235), 0], -Math.PI / 2);
  for (let z = -ZD; z <= ZD; z += 120) mg.add(box, '#a59f90', [XW, F(235), z], [0, 0, 0], [8, 70, 4]);
  mg.add(box, '#a59f90', [XW, F(201), 0], [0, 0, 0], [10, 4, ZD * 2]); mg.add(box, '#a59f90', [XW, F(269), 0], [0, 0, 0], [10, 4, ZD * 2]);
  // 引き戸（前の戸は少し開いている）
  const door = (zc, open) => {
    const z = zc + open, c = '#b08a5e';
    mg.add(box, c, [XW - 2, F(55), z], [0, 0, 0], [4, 110, 95]);
    mg.add(box, c, [XW - 2, F(185), z], [0, 0, 0], [4, 30, 95]);
    mg.add(box, c, [XW - 2, F(140), z - 33], [0, 0, 0], [4, 60, 29]);
    mg.add(box, c, [XW - 2, F(140), z + 33], [0, 0, 0], [4, 60, 29]);
    mg.add(box, '#6a5038', [XW - 4, F(95), z - 40], [0, 0, 0], [2, 12, 4]);
    plane(38, 60, glassMat, [XW - 2, F(140), z], -Math.PI / 2);
  };
  door(-298, 22); door(298, 0);
  mg.add(box, '#6e5a44', [XW, F(201), -298], [0, 0, 0], [12, 4, 100]);
  mg.add(box, '#6e5a44', [XW, F(201), 298], [0, 0, 0], [12, 4, 100]);

  /* ---------- 廊下 ---------- */
  plane(HALL - XW, 1800, std(0x3a3a3c, 0.35, 0.1), [(XW + HALL) / 2, FLOOR, 0], 0, -Math.PI / 2).rotation.set(-Math.PI / 2, 0, 0);
  plane(HALL - XW, 1800, std(0x9a988f, 1), [(XW + HALL) / 2, CEIL, 0], 0, Math.PI / 2);
  plane(1800, 300, std(0x6d6a62, 1), [HALL, 0, 0], -Math.PI / 2);
  plane(HALL - XW, 300, std(0x4a4842, 1), [(XW + HALL) / 2, 0, -900], 0);
  plane(HALL - XW, 300, std(0x4a4842, 1), [(XW + HALL) / 2, 0, 900], Math.PI);
  for (let z = -800; z <= 800; z += 230) plane(150, 110, std(0x1a2436, 0.2, 0.4, { emissive: 0x0c1424 }), [HALL - 1, F(160), z], -Math.PI / 2);
  const exitTex = canvasTex(256, 96, (x, w, h) => {
    x.fillStyle = '#1fd16a'; x.fillRect(0, 0, w, h); x.fillStyle = '#f4fff6';
    x.fillRect(150, 14, 80, 68); x.fillStyle = '#1fd16a'; x.fillRect(160, 22, 60, 58);
    x.fillStyle = '#f4fff6'; x.beginPath(); x.arc(110, 26, 9, 0, 7); x.fill();
    x.lineWidth = 9; x.strokeStyle = '#f4fff6'; x.lineCap = 'round';
    x.beginPath(); x.moveTo(105, 40); x.lineTo(95, 64); x.lineTo(78, 84); x.moveTo(95, 64); x.lineTo(112, 84); x.moveTo(103, 46); x.lineTo(128, 52); x.moveTo(101, 46); x.lineTo(80, 50); x.stroke();
    x.beginPath(); x.moveTo(30, 48); x.lineTo(62, 48); x.moveTo(30, 48); x.lineTo(44, 36); x.moveTo(30, 48); x.lineTo(44, 60); x.stroke();
  });
  const exitSign = new THREE.Mesh(new THREE.BoxGeometry(6, 34, 90), [0, 0, 0, 0, 0, 0].map((_, i) => i < 2 ? new THREE.MeshBasicMaterial({ map: exitTex, toneMapped: false }) : new THREE.MeshBasicMaterial({ color: 0x1a3020 })));
  exitSign.position.set(460, CEIL - 30, -780); exitSign.rotation.y = Math.PI / 2; root.add(exitSign);

  /* ---------- 黒板・教壇・時計 ---------- */
  mg.add(box, '#7a5a3a', [0, F(10), -ZD + 45], [0, 0, 0], [XW * 2 - 2, 20, 90]);   // 教壇
  const boardCv = document.createElement('canvas'); boardCv.width = 1024; boardCv.height = 320;
  const boardTex = new THREE.CanvasTexture(boardCv); boardTex.encoding = THREE.sRGBEncoding; boardTex.anisotropy = 4;
  function chalk(x, text, px, py, size, opts = {}) {
    x.font = `${opts.bold ? 700 : 500} ${size}px "Yu Gothic", "Hiragino Sans", "Noto Sans JP", sans-serif`;
    x.textBaseline = 'top';
    for (let k = 0; k < 6; k++) { x.fillStyle = `rgba(${opts.col || '235,238,230'},${0.12 + rand() * 0.12})`; x.fillText(text, px + (rand() - 0.5) * 3, py + (rand() - 0.5) * 3); }
  }
  function drawBoard(v) {
    const x = boardCv.getContext('2d'), w = 1024, h = 320;
    x.fillStyle = '#26493a'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(220,230,220,${0.03 + rand() * 0.04})`; x.lineWidth = 14 + rand() * 30; x.beginPath(); const px = rand() * w, py = rand() * h; x.moveTo(px, py); x.bezierCurveTo(px + 80, py - 30, px + 140, py + 30, px + 220 + rand() * 100, py + (rand() - 0.5) * 40); x.stroke(); }
    // 右はしに日付と日直（縦書き）
    const vert = (s, px, py, size) => [...s].forEach((ch, i) => chalk(x, ch, px, py + i * size * 1.05, size));
    vert('11月26日', 960, 18, 30); vert('日直', 910, 18, 28);
    chalk(x, '', 0, 0, 10);
    if (v === 0) {
      chalk(x, '自習', 380, 90, 110, { bold: true });
      chalk(x, '※ 下校時刻　18:00', 60, 250, 30);
    } else {
      // 書かれた覚えのない文字
      x.save(); x.translate(330, 60); x.rotate(-0.06);
      const word = v === 1 ? 'みつけた' : 'うしろ';
      [...word].forEach((ch, i) => { x.save(); x.translate(i * 130, (rand() - 0.5) * 30); x.rotate((rand() - 0.5) * 0.25); chalk(x, ch, 0, 0, 120 + rand() * 30, { bold: true }); x.restore(); });
      x.restore();
      for (let i = 0; i < 9; i++) { x.strokeStyle = 'rgba(230,235,228,.18)'; x.lineWidth = 3; x.beginPath(); const px = 300 + rand() * 500; x.moveTo(px, 200 + rand() * 30); x.lineTo(px + (rand() - 0.5) * 20, 300); x.stroke(); }   // 指で引いた線
    }
    boardTex.needsUpdate = true;
  }
  drawBoard(0);
  plane(420, 130, std(0xffffff, 0.9, 0, { map: boardTex }), [0, F(150), -ZD + 1.5]);
  mg.add(box, '#8a6a4a', [0, F(150), -ZD + 0.5], [0, 0, 0], [432, 142, 1]);
  mg.add(box, '#9a9a90', [0, F(84), -ZD + 6], [0, 0, 0], [420, 3, 10]);   // 粉受け
  // 教卓
  mg.add(box, '#9a7650', [0, F(20 + 50), -ZD + 70], [0, 0, 0], [100, 100, 55], 0.05, rand);
  mg.add(box, '#7d5e3e', [0, F(20 + 101), -ZD + 70], [0, 0, 0], [106, 3, 60]);
  // 時計
  const clock = new THREE.Group(); clock.position.set(0, F(252), -ZD + 3); root.add(clock);
  clock.add(new THREE.Mesh(new THREE.CylinderGeometry(19, 19, 4, 32).rotateX(Math.PI / 2), std(0x3a3a3a, 0.5)));
  const face = new THREE.Mesh(new THREE.CircleGeometry(17, 32), std(0xf1eee4, 0.7, 0, { map: canvasTex(128, 128, (x, w) => { x.fillStyle = '#f1eee4'; x.fillRect(0, 0, w, w); x.fillStyle = '#222'; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; x.fillRect(w / 2 + Math.sin(a) * 52 - 2, w / 2 - Math.cos(a) * 52 - 5, 4, 10); } }) }));
  face.position.z = 2.1; clock.add(face);
  const hand = (len, wid, col, z) => { const p = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.5), std(col, 0.5)); m.position.y = len / 2 - 2; p.add(m); p.position.z = z; clock.add(p); return p; };
  const hH = hand(9, 1.6, 0x111111, 2.4), hM = hand(14, 1.1, 0x111111, 2.7), hS = hand(15, 0.4, 0xb02020, 3);
  hH.rotation.z = -(2 + 13 / 60) / 12 * Math.PI * 2; hM.rotation.z = -13 / 60 * Math.PI * 2;
  // スピーカー・掲示物
  mg.add(box, '#c8c2b0', [-260, F(262), -ZD + 8], [0, 0, 0], [40, 30, 14]);
  const notice = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#c9b48e'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { x.fillStyle = ['#f2efe6', '#e8e4d6', '#f6e7c8'][i % 3]; const px = 10 + (i % 3) * 82, py = 10 + ((i / 3) | 0) * 82; x.fillRect(px, py, 70, 72); x.fillStyle = 'rgba(60,60,60,.5)'; for (let k = 0; k < 6; k++) x.fillRect(px + 6, py + 10 + k * 10, 40 + rand() * 18, 3); x.fillStyle = '#c03030'; x.fillRect(px + 32, py + 2, 5, 5); }
  });
  plane(300, 110, std(0xffffff, 1, 0, { map: notice }), [0, F(170), ZD - 1.5], Math.PI);
  plane(70, 100, std(0xffffff, 1, 0, { map: notice }), [-300, F(160), -ZD + 1.5]);

  /* ---------- 机と椅子 ---------- */
  const COLS = [-300, -180, -60, 60, 180, 300], ROWS = [-190, -100, -10, 80, 170];
  COLS.forEach((cx, ci) => ROWS.forEach((cz, ri) => {
    const jx = (rand() - 0.5) * 6, jz = (rand() - 0.5) * 6, x = cx + jx, z = cz + jz;
    mg.add(box, '#c7a272', [x, F(71), z], [0, (rand() - 0.5) * 0.05, 0], [65, 3, 45], 0.06, rand);
    mg.add(box, '#8d6a46', [x, F(64), z], [0, 0, 0], [60, 10, 40]);
    [[-28, -18], [28, -18], [-28, 18], [28, 18]].forEach(([lx, lz]) => mg.add(box, '#55595c', [x + lx, F(33), z + lz], [0, 0, 0], [2.5, 66, 2.5]));
    // 椅子（いくつかは引き出したまま、1つは倒れている）
    const fallen = ci === 4 && ri === 1, out = rand() < 0.35 ? 18 + rand() * 15 : 0, ry = (rand() - 0.5) * (out ? 0.5 : 0.08);
    const ch = new THREE.Group(); ch.position.set(x + (rand() - 0.5) * 6, FLOOR, z + 34 + out); ch.rotation.y = ry;
    if (fallen) { ch.rotation.set(-Math.PI / 2, 0.4, 0); ch.position.y = FLOOR + 20; ch.position.z += 20; }
    ch.updateMatrix();
    const add = (col, p, s) => { const v = new THREE.Vector3(...p).applyMatrix4(ch.matrix); mg.add(box, col, [v.x, v.y, v.z], [ch.rotation.x, ch.rotation.y, ch.rotation.z], s); };
    add('#c7a272', [0, 42, 0], [40, 2.5, 38]); add('#c7a272', [0, 68, 18], [38, 22, 2]);
    [[-17, -16], [17, -16], [-17, 16], [17, 16]].forEach(([lx, lz]) => add('#55595c', [lx, 21, lz], [2.2, 42, 2.2]));
    add('#55595c', [-17, 56, 17], [2, 28, 2]); add('#55595c', [17, 56, 17], [2, 28, 2]);
    if (rand() < 0.3) mg.add(box, ['#2a3d6a', '#6a2a2a', '#2a2a2a'][(rand() * 3) | 0], [x + (rand() - 0.5) * 30, F(75), z - 6], [0, rand() - 0.5, 0], [21, 2, 29]);   // 教科書
  }));

  /* ---------- 後ろのロッカー ---------- */
  for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
    const x = -308 + i * 56, y = 30 + j * 50;
    mg.add(box, '#b9ad94', [x, F(y), ZD - 24], [0, 0, 0], [54, 2, 44]);
    mg.add(box, '#b9ad94', [x - 27, F(y + 25), ZD - 24], [0, 0, 0], [2, 50, 44]);
    mg.add(box, '#3e3a33', [x, F(y + 25), ZD - 45], [0, 0, 0], [52, 48, 2]);
    if (rand() < 0.4) mg.add(box, ['#1d2a4a', '#4a1d1d', '#2a2a2a', '#c96a2a'][(rand() * 4) | 0], [x + (rand() - 0.5) * 8, F(y + 15), ZD - 22], [0, (rand() - 0.5) * 0.3, 0], [34, 26, 22]);
  }
  mg.add(box, '#b9ad94', [0, F(131), ZD - 24], [0, 0, 0], [676, 3, 46]);

  /* ---------- 天井の蛍光灯 ---------- */
  const lampMat = std(0xe8eef4, 0.5, 0, { emissive: 0xeaf2ff, emissiveIntensity: 0 });
  for (const lx of [-150, 150]) for (const lz of [-300, -100, 100, 300]) {
    mg.add(box, '#c9ccce', [lx, CEIL - 4, lz], [0, 0, 0], [130, 6, 24]);
    const tube = new THREE.Mesh(cylG, lampMat); tube.scale.set(2.4, 120, 2.4); tube.rotation.z = Math.PI / 2; tube.position.set(lx, CEIL - 9, lz); root.add(tube);
  }

  root.add(mg.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));

  /* ---------- 窓の外（夜空・月・木・町の明かり） ---------- */
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP;
      float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719))) * 43758.5453); }
      void main(){
        vec3 c = mix(vec3(0.03,0.04,0.07), vec3(0.008,0.012,0.03), smoothstep(-0.05, 0.6, vP.y));
        vec3 g = floor(vP * 260.);
        float s = step(0.9965, h(g)) * smoothstep(0.02, 0.2, vP.y) * (0.5 + 0.5 * h(g + 1.));
        c += vec3(s);
        gl_FragColor = vec4(c, 1.);
        #include <encodings_fragment>
      }`,
  }));
  skyDome.renderOrder = -10; root.add(skyDome);
  const moonDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(128, 128, (x, w) => { x.fillStyle = '#f4f0dc'; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 4, 0, 7); x.fill(); x.fillStyle = 'rgba(160,160,140,.35)'; [[50, 50, 14], [80, 70, 9], [60, 88, 7]].forEach(([a, b, r]) => { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }); }), fog: false, toneMapped: false }));
  moonDisc.scale.set(260, 260, 1); moonDisc.position.set(-5000, 2400, -1500); root.add(moonDisc);
  const moonHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(190,200,255,.5)', 'rgba(190,200,255,0)'), fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  moonHalo.scale.set(1400, 1400, 1); moonHalo.position.copy(moonDisc.position); root.add(moonHalo);
  const out = merger();
  out.add(box, '#141513', [-2400, FLOOR - 400, 0], [0, 0, 0], [4000, 2, 6000]);   // 校庭
  for (let i = 0; i < 26; i++) {
    const z = -2600 + i * 210 + (rand() - 0.5) * 80, x = -700 - rand() * 1600, s = 160 + rand() * 220;
    out.add(cylG, '#0b0c0b', [x, FLOOR - 400 + s * 0.6, z], [0, 0, 0], [10, s * 1.2, 10]);
    out.add(lumpy(1, 0.35, i), '#0c110f', [x, FLOOR - 400 + s * 1.5, z], [0, rand() * 6, 0], [s * 0.8, s * 0.9, s * 0.8], 0.2, rand);
  }
  root.add(out.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
  const cityPos = [];
  for (let i = 0; i < 160; i++) { const a = Math.PI * (0.55 + rand() * 0.9), r = 4000 + rand() * 1500; cityPos.push(Math.cos(a) * r, FLOOR - 380 + rand() * 120, Math.sin(a) * r * 0.9); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cityPos, 3));
  root.add(new THREE.Points(cg, new THREE.PointsMaterial({ map: glowTex(), color: 0xffc070, size: 30, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })));

  /* ---------- カーテン（風で揺れる） ---------- */
  const curtains = [];
  const curtainMat = new THREE.MeshStandardMaterial({ color: 0xc4b48c, roughness: 1, side: THREE.DoubleSide });
  [[-395, 70], [-25, 50], [25, 50], [395, 70], [-185, 40]].forEach(([z, w], i) => {
    const g = new THREE.PlaneGeometry(w, 215, 10, 10); g.rotateY(Math.PI / 2);
    const p = g.attributes.position, base = [];
    for (let k = 0; k < p.count; k++) base.push([p.getX(k), p.getY(k), p.getZ(k)]);
    const m = new THREE.Mesh(g, curtainMat); m.position.set(-XW + 12, F(152), z); root.add(m);
    curtains.push({ g, base, ph: rand() * 6, w });
  });
  let gust = 0;
  anim.push((dt, t) => {
    for (const c of curtains) {
      const p = c.g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const [x, y, z] = c.base[k], v = (107 - y) / 215;   // 上が0、下が1
        const fold = Math.sin(z / c.w * Math.PI * 7) * 4;
        p.setXYZ(k, x + fold + Math.pow(v, 2) * (8 + gust * 45) * (0.5 + 0.5 * Math.sin(t * 1.4 + c.ph + z * 0.03)), y, z + Math.sin(t * 0.9 + c.ph) * v * gust * 10);
      }
      p.needsUpdate = true; c.g.computeVertexNormals();
    }
  });

  /* ---------- 「なにか」 ---------- */
  const ghost = makeGhost(rand);
  root.add(ghost.g);
  const SPOTS = [
    { x: -318, z: -372, pose: 'stand' },
    { x: 340, z: 388, pose: 'wall', ry: 0 },
    { x: -330, z: 125, pose: 'stand' },
    { x: -300, z: 212, pose: 'sit' },
    { x: 430, z: -276, pose: 'window', ry: -Math.PI / 2 },
    { x: 0, z: -355, pose: 'stand', y: 20 },
    { x: 0, z: 330, pose: 'stand' },
    { x: -120, z: 160, pose: 'stand' },
    { x: 120, z: -150, pose: 'stand' },
    { x: 430, z: 298, pose: 'window', ry: -Math.PI / 2 },
    { x: 180, z: 122, pose: 'sit' },
    { x: -120, z: -70, pose: 'hang' },
    { x: 240, z: 30, pose: 'stand' },
  ];
  const G = { spot: null, stage: 0, found: false, visT: 0, hidT: 0, sinceMove: 0, mode: 'idle', scareT: 0, cool: 3, wait: 0 };
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 30), v = new THREE.Vector3();
  function visible(viewCam, pos) {
    if (!viewCam) return false;
    pm.multiplyMatrices(viewCam.projectionMatrix, viewCam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(pm);
    sph.center.copy(pos); return frustum.intersectsSphere(sph);
  }
  const headPos = () => ghost.head.getWorldPosition(v);
  function put(s) {
    G.spot = s;
    ghost.setPose(s.pose);
    const g = ghost.g;
    g.position.set(s.x, FLOOR + (s.y || 0), s.z);
    g.rotation.set(0, s.ry != null ? s.ry : Math.atan2(camPos.x - s.x, camPos.z - s.z), 0);
    if (s.pose === 'sit') { g.position.y -= 32; g.rotation.y = Math.PI; }
    if (s.pose === 'hang') { g.position.y = CEIL; g.rotation.set(Math.PI, 0, 0); g.rotateY(Math.PI - Math.atan2(camPos.x - s.x, camPos.z - s.z)); }   // 天井から逆さに
    g.updateMatrixWorld(true);
    G.found = false; G.visT = 0; G.hidT = 0; G.sinceMove = 0;
  }
  // まだ見えていない場所のうち、段階に応じた距離のところへ移る
  function relocate(viewCam) {
    const want = Math.max(140, 720 - G.stage * 110);
    let best = null, bd = 1e9;
    for (const s of SPOTS) {
      if (s === G.spot) continue;
      v.set(s.x, s.pose === 'hang' ? CEIL - 150 : FLOOR + 150, s.z);
      if (visible(viewCam, v)) continue;
      if (s.pose === 'hang' && G.stage < 4) continue;
      const d = Math.hypot(s.x - camPos.x, s.z - camPos.z), sc = Math.abs(d - want) + rand() * 120;
      if (d < 90) continue;
      if (sc < bd) { bd = sc; best = s; }
    }
    if (!best) best = SPOTS.filter(s => s !== G.spot && s.pose !== 'hang').sort((a, b) => Math.hypot(b.x - camPos.x, b.z - camPos.z) - Math.hypot(a.x - camPos.x, a.z - camPos.z))[0];
    put(best); steps();
  }
  // 背中のすぐ後ろに立つ（振り向くと…）
  function behind() {
    const f = v.set(camFwd.x, 0, camFwd.z); if (f.lengthSq() < 1e-4) f.set(0, 0, -1); f.normalize();
    const x = camPos.x - f.x * 75, z = camPos.z - f.z * 75;
    G.spot = { x, z, pose: 'stand' };
    ghost.setPose('stand');
    ghost.g.position.set(x, camPos.y - 150, z);
    ghost.g.rotation.set(0, Math.atan2(camPos.x - x, camPos.z - z), 0);
    ghost.g.updateMatrixWorld(true);
    G.mode = 'behind'; G.wait = 0; G.found = false;
  }

  /* ---------- 音 ---------- */
  let A = null, bus = null, gIn = null, clockIn = null, winIn = null, hallIn = null, dry = null, nextTick = 0, nextEvent = 20, nextWhisper = 0;
  const walker = new THREE.Object3D(); walker.position.set(470, FLOOR + 20, -900); root.add(walker);
  const windowSpot = new THREE.Object3D(); windowSpot.position.set(-XW, F(170), 0); root.add(windowSpot);
  let walkerOn = false, walkerStep = 0;
  function sound(audio) {
    A = audio; bus = A.bus();
    dry = A.reverb(bus.input, 1.6, 0.35);
    A.noiseLoop(bus.input, { type: 'brown', f: 160, gain: 0.22 });           // 夜の部屋の静けさ
    A.noiseLoop(bus.input, { type: 'pink', filter: 'bandpass', f: 120, q: 3, gain: 0.03 });
    gIn = A.reverb(A.spot(ghost.g, { ref: 90 }), 1.4, 0.4);
    clockIn = A.spot(clock, { ref: 60 });
    winIn = A.spot(windowSpot, { ref: 200 });
    hallIn = A.reverb(A.spot(walker, { ref: 150 }), 2.5, 0.6);
  }
  const step = (inp, when = 0, g = 0.5) => { A.noiseHit(inp, { type: 'brown', filter: 'lowpass', f: 380, gain: g, a: 0.004, d: 0.14, when }); A.noiseHit(inp, { filter: 'bandpass', f: 1800, q: 2, gain: g * 0.12, d: 0.05, when: when + 0.01 }); };
  function steps() { if (!A) return; const n = 2 + (rand() * 2 | 0); for (let i = 0; i < n; i++) step(gIn, i * (0.55 + rand() * 0.15), 0.45); }
  function creak(inp) {
    const c = A.ctx, t = c.currentTime, o = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70 + rand() * 30, t); o.frequency.linearRampToValueAtTime(50 + rand() * 60, t + 0.9);
    bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.25, t + 0.15); g.gain.linearRampToValueAtTime(0.18, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 1);
    o.connect(bp).connect(g).connect(inp); o.start(t); o.stop(t + 1.05);
  }
  function sting() {   // 見つけたとき: 低くにごった音がふくらむ
    const c = A.ctx, t = c.currentTime, g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.25); g.gain.exponentialRampToValueAtTime(0.001, t + 3.2); g.connect(dry);
    [55, 58.3, 82.4, 116.5, 123.5].forEach((f, i) => { const o = c.createOscillator(); o.type = i < 2 ? 'sine' : 'triangle'; o.frequency.value = f; const og = c.createGain(); og.gain.value = i < 2 ? 0.6 : 0.18; o.connect(og).connect(g); o.start(t); o.stop(t + 3.3); });
    A.noiseHit(dry, { type: 'pink', filter: 'bandpass', f: 400, f2: 2400, q: 1.5, gain: 0.18, a: 0.3, d: 1.2 });
  }
  function scream() {  // 飛び出すとき
    const c = A.ctx, t = c.currentTime, g = c.createGain(), ws = c.createWaveShaper();
    const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 4); } ws.curve = curve;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.03); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3);
    ws.connect(g).connect(bus.input);
    [620, 880, 1180, 1530].forEach((f, i) => { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + 1.2); o.detune.value = (i - 1.5) * 25; const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 23 + i * 3; lg.gain.value = f * 0.06; lfo.connect(lg).connect(o.frequency); const og = c.createGain(); og.gain.value = 0.2; o.connect(og).connect(ws); [o, lfo].forEach(x => { x.start(t); x.stop(t + 1.3); }); });
    A.noiseHit(bus.input, { filter: 'highpass', f: 1500, gain: 0.5, a: 0.005, d: 0.6 });
    A.tone(bus.input, { f: 70, f2: 30, gain: 0.9, a: 0.005, d: 0.8 });
  }
  function whisper(inp) {
    const n = 5 + (rand() * 6 | 0); let w = 0;
    for (let i = 0; i < n; i++) { const d = 0.06 + rand() * 0.16; A.noiseHit(inp, { type: 'white', filter: 'bandpass', f: 700 + rand() * 2200, q: 4 + rand() * 6, gain: 0.35, a: 0.02, d, when: w }); w += d + 0.02 + rand() * 0.08; }
  }

  /* ---------- 毎フレーム ---------- */
  let flickT = 0, boardV = 0;
  function flicker(dur = 1.2) { flickT = dur; if (A) { A.tone(bus.input, { type: 'square', f: 120, gain: 0.04, a: 0.01, d: dur }); A.noiseHit(bus.input, { filter: 'highpass', f: 4000, gain: 0.06, d: dur }); } }
  put(SPOTS[0]);

  return {
    id: 'classroom', root, background: new THREE.Color('#04060b'), fog: new THREE.Fog('#05070c', 700, 2600),
    floorY: FLOOR, ar: 'cover',
    sound,
    enter() {
      bus && bus.fadeIn(2.5);
      say('夜の教室です。どこかに、なにかがいます。（ときどき大きな音が出ます）');
      G.stage = 0; G.mode = 'idle'; G.cool = 4; boardV = 0; drawBoard(0);
      put(SPOTS[(rand() * 3) | 0]);
    },
    leave() { bus && bus.fadeOut(); },
    update(dt, t, ctx) {
      camPos.copy(ctx.camPos); if (ctx.camFwd) camFwd.copy(ctx.camFwd);
      anim.forEach(f => f(dt, t));
      hS.rotation.z = -Math.floor(t) / 60 * Math.PI * 2;
      gust = Math.max(0, gust - dt * 0.25);
      ghost.update(dt, t);

      // 蛍光灯のまたたき
      if (flickT > 0) {
        flickT -= dt;
        const on = Math.random() < 0.35 ? 1 : 0;
        flick.intensity = on * 0.9; lampMat.emissiveIntensity = on * 1.6;
      } else { flick.intensity = 0; lampMat.emissiveIntensity = 0; }

      const vc = ctx.viewCam;
      const head = headPos();
      const seen = ghost.g.visible && visible(vc, head);

      if (G.mode === 'scare') {
        G.scareT += dt;
        const k = Math.min(1, G.scareT / 0.22);
        v.copy(camPos).sub(ghost.g.position); v.y = 0; const d = v.length();
        if (d > 25) ghost.g.position.addScaledVector(v.normalize(), Math.min(d - 25, dt * 380));
        ghost.part(k);
        ghost.g.position.x += (Math.random() - 0.5) * 3; ghost.g.position.z += (Math.random() - 0.5) * 3;
        if (G.scareT > 1.1) {
          ghost.g.visible = false; ghost.part(0);
          flicker(0.8);
          boardV = boardV === 1 ? 2 : 1; drawBoard(boardV);
          G.mode = 'cool'; G.cool = 7 + rand() * 6; G.stage = 0;
        }
      } else if (G.mode === 'cool') {
        G.cool -= dt;
        if (G.cool <= 0) { ghost.g.visible = true; G.mode = 'idle'; relocate(vc); }
      } else if (G.mode === 'behind') {
        G.wait += dt;
        if (seen) {
          G.mode = 'scare'; G.scareT = 0;
          if (A) scream();
          try { navigator.vibrate && navigator.vibrate([60, 30, 220, 40, 120]); } catch (e) { /* なくても動く */ }
        } else if (A && G.wait > 6 && t > nextWhisper) { whisper(gIn); nextWhisper = t + 7 + rand() * 6; }
        else if (G.wait > 40) { G.mode = 'idle'; G.stage = 2; relocate(vc); }
      } else {
        G.sinceMove += dt;
        if (seen) {
          G.visT += dt; G.hidT = 0;
          if (!G.found && G.visT > 0.25) { G.found = true; if (A) sting(); }
          if (A && G.found && t > nextWhisper && Math.hypot(head.x - camPos.x, head.z - camPos.z) < 260) { whisper(gIn); nextWhisper = t + 6 + rand() * 6; }
        } else {
          G.hidT += dt;
          if (G.found && G.hidT > 0.9) {
            G.stage++;
            if (G.stage >= 6 + (rand() * 2 | 0)) behind(); else relocate(vc);
          } else if (!G.found && G.sinceMove > 45) relocate(vc);   // 見つけてもらえないときも、そっと場所を変える
        }
      }

      // 時計の音・風・廊下の足音・きしみ
      if (!A) return;
      if (t > nextTick) { A.noiseHit(clockIn, { filter: 'highpass', f: 3000, gain: 0.12, a: 0.001, d: 0.03 }); nextTick = Math.floor(t) + 1; }
      if (t > nextEvent) {
        const r = rand();
        if (r < 0.3) { gust = 1; A.noiseHit(winIn, { type: 'pink', filter: 'bandpass', f: 500, f2: 900, q: 1, gain: 0.35, a: 1.2, d: 2.5 }); creak(winIn); }
        else if (r < 0.6) { walkerOn = true; walkerStep = 0; walker.position.z = rand() < 0.5 ? -900 : 900; walker.userData.dir = -Math.sign(walker.position.z); }
        else if (r < 0.8) creak(dry);
        else flicker(1 + rand());
        nextEvent = t + 15 + rand() * 25;
      }
      if (walkerOn) {
        walker.position.z += walker.userData.dir * dt * 110;
        walkerStep -= dt;
        if (walkerStep <= 0) { step(hallIn, 0, 0.35); walkerStep = 0.55; }
        if (Math.abs(walker.position.z) > 950) walkerOn = false;
      }
    },
  };
}

/* ---------- 「なにか」の姿 ---------- */
function makeGhost(rand) {
  const g = new THREE.Group();
  // 白い服（下へいくほど消える）
  const alpha = canvasTex(64, 256, (x, w, h) => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);
    const gr = x.createLinearGradient(0, h, 0, h * 0.45); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = '#000'; for (let i = 0; i < w; i += 4) x.fillRect(i, h - 40 - rand() * 50, 4, 100);
  }, { srgb: false });
  const prof = [[24, 0], [23, 30], [20, 60], [16, 92], [15, 110], [17, 124], [14, 133], [6, 139], [4.5, 146], [0, 147]].map(([r, y]) => new THREE.Vector2(r, y));
  const dressG = new THREE.LatheGeometry(prof, 20); dressG.scale(1, 1, 0.62);
  const dressM = new THREE.MeshStandardMaterial({ color: 0xc9cdc8, roughness: 1, emissive: 0x20262c, alphaMap: alpha, transparent: true, side: THREE.DoubleSide });
  const dress = new THREE.Mesh(dressG, dressM); g.add(dress);
  const skin = new THREE.MeshStandardMaterial({ color: 0xb9b8b0, roughness: 0.9, emissive: 0x1c1f22 });
  // 腕と手（長い指）
  [-1, 1].forEach(sd => {
    const arm = new THREE.Group(); arm.position.set(sd * 16, 128, 0); arm.rotation.z = sd * 0.06; g.add(arm);
    const sl = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 5.5, 46, 8), dressM); sl.position.y = -23; arm.add(sl);
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3, 26, 6), skin); fa.position.y = -58; arm.add(fa);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 2.5), skin); hand.position.y = -75; arm.add(hand);
    for (let f = 0; f < 4; f++) { const fg = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 13, 4), skin); fg.position.set(-2.2 + f * 1.5, -86, 0); fg.rotation.z = (f - 1.5) * 0.04; arm.add(fg); }
  });
  // 頭・顔・長い黒髪
  const headG = new THREE.Group(); headG.position.y = 140; g.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 12), skin); head.position.y = 12; head.scale.set(0.92, 1.08, 0.95); headG.add(head);
  const faceTex = canvasTex(256, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const sk = x.createRadialGradient(128, 110, 10, 128, 128, 125); sk.addColorStop(0, '#a9ada4'); sk.addColorStop(0.6, '#7d837c'); sk.addColorStop(0.9, '#4a4f4b'); sk.addColorStop(1, 'rgba(40,44,42,0)');
    x.fillStyle = sk; x.beginPath(); x.ellipse(128, 128, 96, 126, 0, 0, 7); x.fill();
    // 落ちくぼんだ目と、小さな白目
    [[84, 96], [172, 96]].forEach(([ex, ey], i) => {
      const e = x.createRadialGradient(ex, ey, 4, ex, ey, 44); e.addColorStop(0, '#000'); e.addColorStop(0.55, 'rgba(5,4,4,.97)'); e.addColorStop(1, 'rgba(30,28,28,0)');
      x.fillStyle = e; x.beginPath(); x.ellipse(ex, ey + 4, 44, 40, 0, 0, 7); x.fill();
      x.fillStyle = '#d9d6c4'; x.beginPath(); x.ellipse(ex + (i ? -4 : 4), ey + 3, 7, 5, 0, 0, 7); x.fill();
      x.fillStyle = '#000'; x.beginPath(); x.arc(ex + (i ? -4 : 4), ey + 3, 2.4, 0, 7); x.fill();
    });
    // 縦に長くあいた口
    const m = x.createLinearGradient(0, 150, 0, 252); m.addColorStop(0, '#0a0606'); m.addColorStop(1, '#000');
    x.fillStyle = 'rgba(30,20,20,.6)'; x.beginPath(); x.ellipse(128, 200, 30, 56, 0, 0, 7); x.fill();
    x.fillStyle = m; x.beginPath(); x.moveTo(108, 160); x.quadraticCurveTo(128, 148, 148, 160); x.quadraticCurveTo(160, 220, 138, 252); x.lineTo(118, 252); x.quadraticCurveTo(96, 220, 108, 160); x.fill();
    x.strokeStyle = 'rgba(20,30,30,.28)'; x.lineWidth = 1.2;
    for (let i = 0; i < 10; i++) { x.beginPath(); let px = 50 + rand() * 156, py = 130 + rand() * 90; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (rand() - 0.5) * 14; py += rand() * 12; x.lineTo(px, py); } x.stroke(); }
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(17, 23), new THREE.MeshStandardMaterial({ map: faceTex, transparent: true, roughness: 0.9, emissive: 0x404442, emissiveMap: faceTex })); face.position.set(0, 6.5, 9.4); headG.add(face);
  const hairA = canvasTex(256, 256, (x, w, h) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 110; i++) { const px = rand() * w, len = h * (0.45 + rand() * 0.55); x.strokeStyle = `rgba(255,255,255,${0.6 + rand() * 0.4})`; x.lineWidth = 1.2 + rand() * 2.4; x.beginPath(); x.moveTo(px, 0); x.bezierCurveTo(px + (rand() - 0.5) * 10, len * 0.3, px + (rand() - 0.5) * 14, len * 0.7, px + (rand() - 0.5) * 10, len); x.stroke(); }
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h * 0.1);
  }, { srgb: false });
  const hairM = new THREE.MeshStandardMaterial({ color: 0x060606, roughness: 0.95, alphaMap: hairA, alphaTest: 0.45, side: THREE.DoubleSide });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(11, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM.clone()); cap.material.alphaMap = null; cap.material.alphaTest = 0; cap.position.y = 13; headG.add(cap);
  const shell = (start, len) => {
    const geo = new THREE.CylinderGeometry(11.3, 17, 100, 16, 8, true, start, len), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {   // 少し波打たせて、きれいな円すいに見えないように
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (50 - y) / 100, n = 1 + k * (0.12 * Math.sin(Math.atan2(x, z) * 5 + y * 0.08) + 0.06 * Math.sin(y * 0.2));
      p.setXYZ(i, x * n, y, z * n);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, hairM); m.position.y = 14 - 50; return m;
  };
  headG.add(shell(0.8, Math.PI * 2 - 1.6));
  const L = new THREE.Group(), Rr = new THREE.Group(); L.add(shell(-0.84, 0.86)); Rr.add(shell(-0.02, 0.86)); headG.add(L, Rr);

  let pose = 'stand', parted = 0;
  return {
    g, head,
    setPose(p) {
      pose = p;
      headG.rotation.set(p === 'sit' ? 0.75 : p === 'wall' ? 0.25 : 0.12, 0, p === 'stand' ? 0.16 : 0);
    },
    part(k) { parted = k; L.rotation.y = -k * 1.3; Rr.rotation.y = k * 1.3; headG.rotation.x = 0.12 * (1 - k) - 0.15 * k; },
    update(dt, t) {
      // ほんのわずかに揺れる（呼吸のような）
      if (!parted) headG.rotation.z += (Math.sin(t * 0.7) * 0.02 + (pose === 'stand' ? 0.16 : 0) - headG.rotation.z) * Math.min(1, dt * 2);
    },
  };
}
