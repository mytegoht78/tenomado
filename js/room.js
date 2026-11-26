// 八畳の和室の真ん中に座っている。目の高さが y=0、畳は y=-80。単位は cm。
// 北（最初に向いた方向, -z）: 障子を開けた先に縁側と庭
// 東（右, +x）: 床の間と違い棚 / 西（左, -x）: 襖 / 南（背中, +z）: 丸窓
import * as THREE from 'three';
import { rng, canvasTex, speckle, vgrad, std, merger, lumpy } from './util.js';

const FLOOR = -80, CEIL = 160, KAMOI = 100, R = 180;   // 部屋の半分の幅 = 180（八畳 ≒ 360cm 四方）
const ENG = -270, GROUND = -125;                        // 縁側の外側の端、庭の地面

export function buildRoom({ mobile }) {
  const rand = rng(8);
  const root = new THREE.Group();
  const room = new THREE.Group(); root.add(room);       // 部屋（消せる）
  const outside = new THREE.Group(); root.add(outside); // 庭・空・山（360°写真のときは隠す）
  const anim = [];

  /* ---------- 光 ---------- */
  root.add(new THREE.HemisphereLight(0xeef3ff, 0x8a7a5a, 0.55));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.6); sun.position.set(-300, 600, -900); root.add(sun);
  const fill = new THREE.DirectionalLight(0xffe2b8, 0.35); fill.position.set(200, 100, 600); root.add(fill);
  const lampLight = new THREE.PointLight(0xffc98a, 0.55, 700, 1.4); lampLight.position.set(0, 95, -40); room.add(lampLight);

  /* ---------- テクスチャ ---------- */
  const plaster = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#cdb88e'; x.fillRect(0, 0, w, h); speckle(x, w, h, 6000, ['#bfa97c', '#d9c69e', '#b39f74', '#c4ae82'], 2, rand, 0.7); }, { repeat: [3, 2] });
  const plasterMat = std(0xffffff, 1, 0, { map: plaster });
  const woodTex = (base, w = 512, h = 128, lines = 60) => canvasTex(w, h, (x) => {
    x.fillStyle = base; x.fillRect(0, 0, w, h);
    for (let i = 0; i < lines; i++) {
      const y = rand() * h, a = 0.05 + rand() * 0.12;
      x.strokeStyle = rand() < 0.5 ? `rgba(50,30,15,${a})` : `rgba(200,160,110,${a * 0.7})`; x.lineWidth = 0.6 + rand() * 2;
      x.beginPath(); x.moveTo(0, y); for (let px = 0; px <= w; px += 16) x.lineTo(px, y + Math.sin(px * 0.012 + i) * 3); x.stroke();
    }
  });

  /* ---------- 畳（八畳） ---------- */
  const tatamiTex = canvasTex(1024, 1024, (x, w) => {
    const s = w / 360;
    x.fillStyle = '#2a2a22'; x.fillRect(0, 0, w, w);
    const mat = (mx, my, mw, mh) => {
      const vertical = mh > mw;
      const g = x.createLinearGradient(mx * s, my * s, (mx + mw) * s, (my + mh) * s);
      g.addColorStop(0, '#bcb47a'); g.addColorStop(1, '#b2aa70');
      x.fillStyle = g; x.fillRect(mx * s, my * s, mw * s, mh * s);
      x.strokeStyle = 'rgba(105,100,55,.32)'; x.lineWidth = 1;
      if (vertical) for (let i = mx * s; i < (mx + mw) * s; i += 3) { x.beginPath(); x.moveTo(i, my * s); x.lineTo(i, (my + mh) * s); x.stroke(); }
      else for (let j = my * s; j < (my + mh) * s; j += 3) { x.beginPath(); x.moveTo(mx * s, j); x.lineTo((mx + mw) * s, j); x.stroke(); }
      x.fillStyle = '#2f2b22';                         // 畳の縁（長い辺）
      if (vertical) { x.fillRect(mx * s, my * s, 7, mh * s); x.fillRect((mx + mw) * s - 7, my * s, 7, mh * s); }
      else { x.fillRect(mx * s, my * s, mw * s, 7); x.fillRect(mx * s, (my + mh) * s - 7, mw * s, 7); }
    };
    mat(0, 0, 180, 90); mat(180, 0, 180, 90);
    mat(0, 90, 90, 180); mat(90, 90, 180, 90); mat(90, 180, 180, 90); mat(270, 90, 90, 180);
    mat(0, 270, 180, 90); mat(180, 270, 180, 90);
  });
  const tatami = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), std(0xffffff, 0.9, 0, { map: tatamiTex }));
  tatami.rotation.x = -Math.PI / 2; tatami.position.y = FLOOR; room.add(tatami);

  /* ---------- 天井（竿縁天井） ---------- */
  const ceilTex = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#9a7a56'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 32) { x.fillStyle = `rgb(${150 + rand() * 25},${115 + rand() * 18},${80 + rand() * 14})`; x.fillRect(i, 0, 31, h); x.fillStyle = 'rgba(40,25,10,.5)'; x.fillRect(i + 31, 0, 1, h); }
    x.fillStyle = '#5a4028'; for (let j = 0; j < h; j += 64) x.fillRect(0, j, w, 5);   // 竿縁
  });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 2 * R), std(0xffffff, 0.8, 0, { map: ceilTex }));
  ceil.rotation.x = Math.PI / 2; ceil.position.y = CEIL; room.add(ceil);

  const mg = merger();
  const box = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(1, 1, 1, 24), ball = new THREE.IcosahedronGeometry(1, 2), cone6 = new THREE.ConeGeometry(1, 1, 6);
  const POST = '#7a5a3c', BEAM = '#6e5034';
  const B = (pos, size, col, rot = [0, 0, 0]) => mg.add(box, col, pos, rot, size, 0.03, rand);

  /* 柱・鴨居・長押（四方） */
  [[-R, -R], [R, -R], [-R, R], [R, R]].forEach(([x, z]) => B([x, (FLOOR + CEIL) / 2, z], [12, CEIL - FLOOR, 12], POST));
  B([0, KAMOI + 4, -R], [2 * R, 8, 10], BEAM); B([0, KAMOI + 4, R], [2 * R, 8, 10], BEAM);
  B([-R, KAMOI + 4, 0], [10, 8, 2 * R], BEAM); B([R, KAMOI + 4, 0], [10, 8, 2 * R], BEAM);
  B([0, KAMOI + 16, R - 3], [2 * R, 9, 4], BEAM); B([-R + 3, KAMOI + 16, 0], [4, 9, 2 * R], BEAM);
  B([0, CEIL - 3, -R + 3], [2 * R, 6, 6], BEAM); B([0, CEIL - 3, R - 3], [2 * R, 6, 6], BEAM);
  B([-R + 3, CEIL - 3, 0], [6, 6, 2 * R], BEAM); B([R - 3, CEIL - 3, 0], [6, 6, 2 * R], BEAM);
  B([0, FLOOR + 1.5, -R], [2 * R, 3, 10], BEAM);    // 敷居

  /* ---------- 北: 障子・欄間・縁側 ---------- */
  const shojiTex = canvasTex(256, 512, (x, w, h) => {
    x.fillStyle = '#f4efe2'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#c8b48e';
    for (let i = 0; i <= 4; i++) x.fillRect(i * (w - 8) / 4, 0, 8, h);
    for (let j = 0; j <= 8; j++) x.fillRect(0, j * (h * 0.8 - 8) / 8, w, 8);
    x.fillStyle = '#a88a62'; x.fillRect(0, h * 0.8, w, h * 0.2);
    x.strokeStyle = '#8a6a48'; x.lineWidth = 14; x.strokeRect(7, 7, w - 14, h - 14);
  });
  const shojiMat = new THREE.MeshStandardMaterial({ map: shojiTex, roughness: 0.9, emissive: 0xfff6e6, emissiveIntensity: 0.3, emissiveMap: shojiTex });
  const SH = KAMOI - FLOOR;
  [[-R + 45, -4], [-R + 51, -10], [R - 45, -4], [R - 51, -10]].forEach(([x, dz]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(90, SH, 3), shojiMat); m.position.set(x, FLOOR + SH / 2, -R + dz + 8); room.add(m);
  });
  // 欄間（透かし彫り）
  const ranmaTex = canvasTex(1024, 128, (x, w, h) => {
    x.fillStyle = '#8a643f'; x.fillRect(0, 0, w, h);
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {                         // 雲の形を抜く
      const cx = 60 + i * 112, cy = 64 + Math.sin(i * 1.7) * 14;
      for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(cx + (k - 1.5) * 18, cy + (k % 2 ? -8 : 6), 16 + (k % 2) * 4, 0, 7); x.fill(); }
    }
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = '#5a4028'; x.lineWidth = 10; x.strokeRect(5, 5, w - 10, h - 10);
  });
  const ranma = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, 40), std(0xffffff, 0.8, 0, { map: ranmaTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
  ranma.position.set(0, KAMOI + 30, -R); room.add(ranma);
  const wallN = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, CEIL - KAMOI - 50), plasterMat); wallN.position.set(0, (KAMOI + 50 + CEIL) / 2, -R - 1); room.add(wallN);
  // 縁側
  const boardTex = canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#a07a52'; x.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { x.fillStyle = `rgb(${150 + rand() * 30},${112 + rand() * 20},${74 + rand() * 14})`; x.fillRect(0, y, w, 31); x.fillStyle = 'rgba(50,30,15,.6)'; x.fillRect(0, y + 31, w, 1.5); }
  }, { repeat: [8, 1] });
  const eng = new THREE.Mesh(new THREE.PlaneGeometry(1000, -ENG - R), std(0xffffff, 0.5, 0, { map: boardTex }));
  eng.rotation.x = -Math.PI / 2; eng.position.set(0, FLOOR, (ENG - R) / 2); room.add(eng);
  B([0, (FLOOR + GROUND) / 2 - 2, ENG], [1000, FLOOR - GROUND - 4, 6], '#5a3f28');
  [-R, R, -480, 480].forEach(x => B([x, (GROUND + 190) / 2, ENG + 6], [12, 190 - GROUND, 12], POST));
  B([0, 190, ENG + 6], [1060, 14, 14], BEAM);
  B([0, 205, (ENG - 60 - R) / 2], [1100, 12, -ENG + 60 + R], '#3d3a38');           // 軒（下から見える）
  // 縁側の左右の壁（外へ伸びる部屋の壁）
  [-1, 1].forEach(s => { const m = new THREE.Mesh(new THREE.PlaneGeometry(-ENG - R, 290), plasterMat); m.rotation.y = s * Math.PI / 2; m.position.set(-s * 500, 65, (ENG - R) / 2); room.add(m); });

  /* ---------- 東: 床の間と違い棚 ---------- */
  const TD = 70, TZ0 = -150, TZ1 = 30, OTOSHI = 92;   // 奥行き, 床の間の範囲, 落とし掛けの高さ
  const alcoveBack = new THREE.Mesh(new THREE.PlaneGeometry(R - TZ0, OTOSHI - FLOOR + 10), plasterMat);
  alcoveBack.rotation.y = -Math.PI / 2; alcoveBack.position.set(R + TD, (FLOOR + OTOSHI + 10) / 2, (TZ0 + R) / 2); room.add(alcoveBack);
  [TZ0, R].forEach(z => { const m = new THREE.Mesh(new THREE.PlaneGeometry(TD, OTOSHI - FLOOR + 10), plasterMat); m.rotation.y = z === TZ0 ? 0 : Math.PI; m.position.set(R + TD / 2, (FLOOR + OTOSHI + 10) / 2, z); room.add(m); });
  const alcoveTop = new THREE.Mesh(new THREE.PlaneGeometry(TD, R - TZ0), std(0x9a7a56, 0.8)); alcoveTop.rotation.x = Math.PI / 2; alcoveTop.position.set(R + TD / 2, OTOSHI + 10, (TZ0 + R) / 2); room.add(alcoveTop);
  const wallE = new THREE.Mesh(new THREE.PlaneGeometry(R - TZ0, CEIL - OTOSHI), plasterMat); wallE.rotation.y = -Math.PI / 2; wallE.position.set(R, (CEIL + OTOSHI) / 2, (TZ0 + R) / 2); room.add(wallE);
  const wallE2 = new THREE.Mesh(new THREE.PlaneGeometry(TZ0 + R, CEIL - FLOOR), plasterMat); wallE2.rotation.y = -Math.PI / 2; wallE2.position.set(R, (CEIL + FLOOR) / 2, (TZ0 - R) / 2); room.add(wallE2);
  B([R + TD / 2, FLOOR + 5, (TZ0 + TZ1) / 2], [TD, 10, TZ1 - TZ0], '#3a2618');     // 床板（黒っぽく磨かれた板）
  B([R + 2, OTOSHI + 4, (TZ0 + R) / 2], [6, 8, R - TZ0], '#4a3424');               // 落とし掛け
  mg.add(cyl, '#8a6a4a', [R, (FLOOR + CEIL) / 2, TZ1], [0, 0.4, 0], [7, CEIL - FLOOR, 7]);   // 床柱
  // 掛け軸
  const scrollTex = canvasTex(256, 768, (x, w, h) => {
    x.fillStyle = '#6b7a5a'; x.fillRect(0, 0, w, h);                         // 表装
    x.fillStyle = '#c9b88a'; x.fillRect(0, 110, w, 8); x.fillRect(0, h - 170, w, 8);
    x.fillStyle = '#efe6cf'; x.fillRect(26, 130, w - 52, h - 310);           // 本紙
    x.strokeStyle = 'rgba(20,20,20,.88)'; x.lineCap = 'round';              // 円相（一筆の円）
    for (let i = 0; i < 60; i++) {
      const a0 = -1.9 + i * 0.095, r = 78, cx = w / 2, cy = 330;
      x.lineWidth = 15 * (1 - i / 75) + 2;
      x.beginPath(); x.arc(cx, cy, r + Math.sin(i * 0.3) * 1.5, a0, a0 + 0.12); x.stroke();
    }
    x.fillStyle = '#b8342a'; x.fillRect(w / 2 + 40, 470, 18, 18);           // 落款
    x.fillStyle = '#2a2018'; x.fillRect(0, 0, w, 10); x.fillRect(0, h - 26, w, 26);   // 軸
  });
  const scroll = new THREE.Mesh(new THREE.PlaneGeometry(52, 156), std(0xffffff, 0.9, 0, { map: scrollTex }));
  scroll.rotation.y = -Math.PI / 2; scroll.position.set(R + TD - 1, 2, (TZ0 + TZ1) / 2); room.add(scroll);
  // 生け花
  const VX = R + 38, VZ = (TZ0 + TZ1) / 2 + 40;
  mg.add(cyl, '#2f3a4a', [VX, FLOOR + 10 + 11, VZ], [0, 0, 0], [7, 22, 7]);
  [[-0.5, 0.2, 52], [0.3, -0.3, 40], [0.7, 0.4, 30]].forEach(([ax, az, len]) => {
    const tx = VX + Math.sin(az) * len * 0.5, ty = FLOOR + 32 + Math.cos(ax) * len / 2, tz = VZ + Math.sin(ax) * len * 0.5;
    mg.add(cyl, '#4a3a28', [tx, ty, tz], [ax, 0, az], [0.5, len, 0.5]);
    mg.add(ball, rand() < 0.5 ? '#d8505a' : '#f2e6e8', [VX + Math.sin(az) * len, FLOOR + 32 + Math.cos(ax) * len, VZ + Math.sin(ax) * len], [0, 0, 0], 3.2, 0.1, rand);
  });
  for (let i = 0; i < 6; i++) mg.add(ball, '#3f6a38', [VX + (rand() - 0.5) * 14, FLOOR + 34 + rand() * 12, VZ + (rand() - 0.5) * 14], [0, 0, 0], [5, 2, 3], 0.1, rand);
  // 違い棚と天袋・地袋（TZ1〜R）
  B([R + TD / 2, -12, (TZ1 + 115) / 2], [TD - 4, 3, 115 - TZ1], '#5a3f28');
  B([R + TD / 2, 6, (100 + R) / 2], [TD - 4, 3, R - 100], '#5a3f28');
  B([R + TD / 2, -3, 107], [2, 18, 2], '#3a2618');
  const fusumaSmall = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#e8dcc0'; x.fillRect(0, 0, w, h); x.strokeStyle = '#2a2018'; x.lineWidth = 8; x.strokeRect(4, 4, w / 2 - 4, h - 8); x.strokeRect(w / 2, 4, w / 2 - 4, h - 8); x.fillStyle = '#7a6a4a'; [w * 0.4, w * 0.6].forEach(px => { x.beginPath(); x.arc(px, h / 2, 6, 0, 7); x.fill(); }); });
  const fsMat = std(0xffffff, 0.8, 0, { map: fusumaSmall });
  const tenbukuro = new THREE.Mesh(new THREE.PlaneGeometry(R - TZ1, 32), fsMat); tenbukuro.rotation.y = -Math.PI / 2; tenbukuro.position.set(R + 3, OTOSHI - 8, (TZ1 + R) / 2); room.add(tenbukuro);
  B([R + TD / 2, OTOSHI - 24, (TZ1 + R) / 2], [TD, 2, R - TZ1], '#5a3f28');
  const jibukuro = new THREE.Mesh(new THREE.PlaneGeometry(R - TZ1, 30), fsMat); jibukuro.rotation.y = -Math.PI / 2; jibukuro.position.set(R + 3, FLOOR + 15, (TZ1 + R) / 2); room.add(jibukuro);
  B([R + TD / 2, FLOOR + 30, (TZ1 + R) / 2], [TD, 2, R - TZ1], '#5a3f28');
  B([R + 38, -6, 60], [14, 9, 14], '#2a2a30');   // 棚の上の香炉
  mg.add(ball, '#b89a4a', [R + 38, 0, 60], [0, 0, 0], [5, 3, 5]);

  /* ---------- 西: 襖（青海波） ---------- */
  const fusumaTex = canvasTex(512, 1024, (x, w, h) => {
    x.fillStyle = '#eadfc4'; x.fillRect(0, 0, w, h);
    const r = 36;
    for (let row = -1; row < h / (r / 2) + 2; row++) for (let col = -1; col < w / r + 2; col++) {
      const cx = col * r * 2 + (row % 2 ? r : 0), cy = row * r / 2;
      for (let k = 4; k >= 1; k--) {
        x.fillStyle = k % 2 ? '#eadfc4' : 'rgba(120,150,170,.55)';
        x.beginPath(); x.arc(cx, cy, r * k / 4, Math.PI, 0); x.fill();
      }
      x.strokeStyle = 'rgba(90,120,140,.6)'; x.lineWidth = 1.2; x.beginPath(); x.arc(cx, cy, r, Math.PI, 0); x.stroke();
    }
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(220,190,120,.35)'); g.addColorStop(0.5, 'rgba(220,190,120,0)'); g.addColorStop(1, 'rgba(220,190,120,.25)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#1e1810'; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = '#6a5a3a'; x.beginPath(); x.arc(w - 50, h * 0.52, 14, 0, 7); x.fill();
    x.fillStyle = '#2a2018'; x.beginPath(); x.arc(w - 50, h * 0.52, 7, 0, 7); x.fill();
  });
  const fusumaMat = std(0xffffff, 0.75, 0, { map: fusumaTex });
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(2.5, SH, 90), fusumaMat);
    m.position.set(-R + 2 + (i % 2) * 2.5, FLOOR + SH / 2, -R + 45 + i * 90); room.add(m);
  }
  const wallW = new THREE.Mesh(new THREE.PlaneGeometry(2 * R, CEIL - KAMOI), plasterMat); wallW.rotation.y = Math.PI / 2; wallW.position.set(-R, (CEIL + KAMOI) / 2, 0); room.add(wallW);

  /* ---------- 南: 丸窓 ---------- */
  const WR = 55, WY = 15;
  const wallShape = new THREE.Shape(); wallShape.moveTo(-R, FLOOR); wallShape.lineTo(R, FLOOR); wallShape.lineTo(R, CEIL); wallShape.lineTo(-R, CEIL); wallShape.closePath();
  const hole = new THREE.Path(); hole.absarc(0, WY, WR, 0, Math.PI * 2, true); wallShape.holes.push(hole);
  const wsGeo = new THREE.ShapeGeometry(wallShape, 48);
  const uvS = wsGeo.attributes.uv, psS = wsGeo.attributes.position;
  for (let i = 0; i < uvS.count; i++) uvS.setXY(i, psS.getX(i) / 120, psS.getY(i) / 120);
  const wallS = new THREE.Mesh(wsGeo, plasterMat); wallS.rotation.y = Math.PI; wallS.position.z = R; room.add(wallS);
  const roundTex = canvasTex(512, 512, (x, w) => {
    x.fillStyle = '#fbf4e2'; x.fillRect(0, 0, w, w);
    const g = x.createRadialGradient(w / 2, w / 2, 20, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(200,170,120,.25)'); x.fillStyle = g; x.fillRect(0, 0, w, w);
    x.fillStyle = '#b89a6a';
    for (let i = 1; i < 6; i++) x.fillRect(i * w / 6 - 4, 0, 8, w);
    for (let j = 1; j < 4; j++) x.fillRect(0, j * w / 4 - 4, w, 8);
  });
  const roundWin = new THREE.Mesh(new THREE.CircleGeometry(WR, 48), new THREE.MeshStandardMaterial({ map: roundTex, emissive: 0xfff3dc, emissiveMap: roundTex, emissiveIntensity: 0.75, roughness: 1 }));
  roundWin.rotation.y = Math.PI; roundWin.position.set(0, WY, R + 6); room.add(roundWin);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(WR + 2, 2.6, 10, 64), std(0x3a2a1c, 0.6)); ring.position.set(0, WY, R - 0.5); room.add(ring);
  const sill = new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, 6, 48, 1, true), std(0x8a6a48, 0.7, 0, { side: THREE.DoubleSide })); sill.rotation.x = Math.PI / 2; sill.position.set(0, WY, R + 3); room.add(sill);

  /* ---------- 家具: 座卓・座布団・行灯・照明 ---------- */
  const TZ = -75;
  const tableTex = woodTex('#5a3a22', 512, 256, 50);
  const table = new THREE.Mesh(new THREE.BoxGeometry(120, 5, 80), std(0xffffff, 0.35, 0, { map: tableTex }));
  table.position.set(0, FLOOR + 33, TZ); room.add(table);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B([a * 52, FLOOR + 15, TZ + b * 32], [7, 30, 7], '#4a2e1a'));
  mg.add(cyl, '#e8e2d2', [18, FLOOR + 39.5, TZ + 12], [0, 0, 0], [3.6, 8, 3.6]);        // 湯のみ
  mg.add(cyl, '#5f7a4a', [18, FLOOR + 43.6, TZ + 12], [0, 0, 0], [3.2, 0.3, 3.2]);
  mg.add(ball, '#3b3f44', [-14, FLOOR + 41, TZ], [0, 0, 0], [8, 6.5, 8]);               // 急須
  mg.add(cyl, '#2b2e32', [-5, FLOOR + 42, TZ], [0, 0, 1.1], [1, 8, 1]);
  mg.add(cyl, '#d8d2c2', [-30, FLOOR + 36.3, TZ + 18], [0, 0, 0], [9, 0.8, 9]);           // 皿と和菓子
  mg.add(ball, '#e89ab0', [-30, FLOOR + 38.5, TZ + 18], [0, 0, 0], [3.6, 2.4, 3.6]);
  mg.add(ball, '#9ac078', [-25, FLOOR + 38.5, TZ + 15], [0, 0, 0], [3.2, 2.2, 3.2]);
  const zabuton = (x, z, col) => { B([x, FLOOR + 4, z], [62, 7, 66], col); mg.add(ball, col, [x, FLOOR + 6.5, z], [0, 0, 0], [28, 3, 30]); };
  zabuton(0, 8, '#6a3a5a'); zabuton(0, TZ - 72, '#6a3a5a');
  // 行灯（南西の隅）
  const AX = -135, AZ = 135;
  const andonTex = canvasTex(128, 256, (x, w, h) => { x.fillStyle = '#fff3d8'; x.fillRect(0, 0, w, h); x.fillStyle = '#6a4a2a'; x.fillRect(0, 0, 6, h); x.fillRect(w - 6, 0, 6, h); x.fillRect(0, h / 2 - 3, w, 6); });
  const andon = new THREE.Mesh(new THREE.BoxGeometry(26, 50, 26), new THREE.MeshStandardMaterial({ map: andonTex, emissive: 0xffd9a0, emissiveMap: andonTex, emissiveIntensity: 1.1 }));
  andon.position.set(AX, FLOOR + 35, AZ); room.add(andon);
  [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([a, b]) => B([AX + a * 13, FLOOR + 30, AZ + b * 13], [2, 60, 2], '#4a3020'));
  const andonLight = new THREE.PointLight(0xffb870, 0.6, 320, 1.5); andonLight.position.set(AX, FLOOR + 38, AZ); room.add(andonLight);
  // 吊り下げ照明（和紙の提灯形）
  const lampTex = canvasTex(256, 128, (x, w, h) => { x.fillStyle = '#fff4dc'; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(160,120,70,.5)'; x.lineWidth = 2; for (let j = 8; j < h; j += 12) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); } });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), new THREE.MeshStandardMaterial({ map: lampTex, emissive: 0xffe2b0, emissiveMap: lampTex, emissiveIntensity: 1.0 }));
  lamp.scale.set(22, 17, 22); lamp.position.set(0, 100, -40); room.add(lamp);
  mg.add(cyl, '#2a2018', [0, (CEIL + 117) / 2, -40], [0, 0, 0], [0.4, CEIL - 117, 0.4]);
  mg.add(cyl, '#2a2018', [0, 117, -40], [0, 0, 0], [8, 2, 8]);

  /* ---------- 庭（北の縁側の先） ---------- */
  const og = merger();
  const skyTex = canvasTex(16, 512, (x, w, h) => vgrad(x, w, h, [[0, '#5d9bd6'], [0.35, '#9cc8ec'], [0.5, '#dbe9f2'], [0.52, '#c9d6cf'], [1, '#9aa58f']]));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(9000, 32, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, toneMapped: false }));
  outside.add(sky);
  const mtTex = canvasTex(2048, 512, (x, w, h) => {
    const ridge = (col, base, amp, f, ph) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= w; i += 8) x.lineTo(i, base - amp * (0.55 * Math.sin(i * f + ph) + 0.3 * Math.sin(i * f * 2.7 + ph * 2) + 0.15 * Math.sin(i * f * 7 + ph))); x.lineTo(w, h); x.fill(); };
    ridge('#a9bccb', 260, 150, 0.004, 1); ridge('#8ea7b3', 330, 120, 0.006, 4); ridge('#6f8f88', 400, 70, 0.009, 2);
  });
  const mts = new THREE.Mesh(new THREE.PlaneGeometry(26000, 6500), new THREE.MeshBasicMaterial({ map: mtTex, transparent: true, fog: false }));
  mts.position.set(0, 1200, -7000); outside.add(mts);
  const gravel = canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#e6e0d0'; x.fillRect(0, 0, w, h);
    speckle(x, w, h, 14000, ['#cfc8b6', '#f4f0e6', '#bdb5a2'], 2, rand);
    x.strokeStyle = 'rgba(120,110,90,.28)'; x.lineWidth = 2;
    for (let y = 6; y < h; y += 14) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
  }, { repeat: [12, 3] });
  const g1 = new THREE.Mesh(new THREE.PlaneGeometry(1800, 260), std(0xffffff, 1, 0, { map: gravel }));
  g1.rotation.x = -Math.PI / 2; g1.position.set(0, GROUND, ENG - 130); outside.add(g1);
  const moss = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5f8a3e'; x.fillRect(0, 0, w, h); speckle(x, w, h, 20000, ['#4f7a32', '#73a04a', '#3f6a2a', '#86b05a'], 3, rand); }, { repeat: [16, 10] });
  const g2 = new THREE.Mesh(new THREE.PlaneGeometry(3600, 2400), std(0xffffff, 1, 0, { map: moss }));
  g2.rotation.x = -Math.PI / 2; g2.position.set(0, GROUND - 0.5, ENG - 260 - 1200); outside.add(g2);
  const fenceTex = canvasTex(512, 256, (x, w, h) => {
    x.fillStyle = '#b39a5e'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 10) { const g = x.createLinearGradient(i, 0, i + 10, 0); g.addColorStop(0, '#8a7442'); g.addColorStop(0.5, '#d2bb7f'); g.addColorStop(1, '#7a6438'); x.fillStyle = g; x.fillRect(i, 0, 10, h); }
    x.fillStyle = '#4a3a24'; [0.25, 0.7].forEach(p => x.fillRect(0, h * p, w, 7));
  }, { repeat: [40, 1] });
  const fence = new THREE.Mesh(new THREE.PlaneGeometry(3600, 110), std(0xffffff, 0.9, 0, { map: fenceTex }));
  fence.position.set(0, GROUND + 55, -1060); outside.add(fence);
  const rocks = [0, 1, 2, 3].map(i => lumpy(1, 0.2, i * 5.1, [1, 0.65, 0.9]));
  const rock = (x, z, s, c = '#8a877e') => og.add(rocks[(rand() * 4) | 0], c, [x, GROUND + s * 0.2, z], [0, rand() * 3, 0], s, 0.08, rand);
  for (let i = 0; i < 7; i++) og.add(cyl, '#9b978c', [-20 - i * 14 + rand() * 10, GROUND + 1.5, ENG - 40 - i * 34], [0, 0, 0], [16 + rand() * 5, 3, 13 + rand() * 4], 0.08, rand);
  const LX = -120, LZ = -560;
  og.add(cyl, '#8f8c84', [LX, GROUND + 8, LZ], [0, 0, 0], [22, 16, 22]);
  og.add(cyl, '#99968e', [LX, GROUND + 50, LZ], [0, 0, 0], [8, 70, 8]);
  og.add(box, '#8f8c84', [LX, GROUND + 90, LZ], [0, 0, 0], [30, 10, 30]);
  og.add(box, '#a39f96', [LX, GROUND + 108, LZ], [0, 0, 0], [24, 26, 24]);
  og.add(cone6, '#7f7c75', [LX, GROUND + 134, LZ], [0, 0, 0], [30, 26, 30]);
  og.add(ball, '#8f8c84', [LX, GROUND + 150, LZ], [0, 0, 0], 6);
  rock(LX + 30, LZ + 20, 18); rock(LX - 35, LZ - 10, 24);
  const PX = 160, PZ = -720;
  for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; rock(PX + Math.cos(a) * 118, PZ + Math.sin(a) * 66, 14 + rand() * 16, ['#7d7a72', '#8f8b82', '#6f6c66'][i % 3]); }
  const pine = (x, z, s) => {
    let px = x, py = GROUND, ang = 0.3;
    for (let i = 0; i < 6; i++) {
      const len = 45 * s, nx = px + Math.sin(ang) * len, ny = py + Math.cos(ang) * len * 0.95;
      og.add(cyl, '#5a4434', [(px + nx) / 2, (py + ny) / 2, z], [0, 0, -ang], [8 * s * (1 - i * 0.1), len + 4, 8 * s * (1 - i * 0.1)], 0.05, rand);
      px = nx; py = ny; ang += (i % 2 ? -0.55 : 0.45);
      if (i >= 2) for (let j = 0; j < 3; j++) og.add(ball, '#2f5a32', [px + (rand() - 0.5) * 70 * s, py + rand() * 12 * s, z + (rand() - 0.5) * 60 * s], [0, rand() * 3, 0], [45 * s, 14 * s, 38 * s], 0.12, rand);
    }
  };
  pine(300, -620, 1.1); pine(-420, -920, 0.9);
  const maple = (x, z, s) => {
    og.add(cyl, '#5e4a3a', [x, GROUND + 70 * s, z], [0, 0, 0.08], [6 * s, 140 * s, 6 * s]);
    for (let j = 0; j < 14; j++) og.add(ball, ['#c8402a', '#e0662f', '#b8302a', '#e89040'][j % 4], [x + (rand() - 0.5) * 120 * s, GROUND + (120 + rand() * 90) * s, z + (rand() - 0.5) * 80 * s], [rand(), rand(), 0], (26 + rand() * 16) * s, 0.1, rand);
  };
  maple(-330, -740, 1.0); maple(560, -900, 0.8);
  for (let i = 0; i < 18; i++) og.add(ball, '#3f7a38', [(rand() - 0.5) * 1400, GROUND + 18, -870 - rand() * 160], [0, rand() * 3, 0], [36 + rand() * 30, 28 + rand() * 14, 30 + rand() * 16], 0.1, rand);
  for (let i = 0; i < 70; i++) { const x = (rand() - 0.5) * 4200, z = -1600 - rand() * 1100, h = 110 + rand() * 150; og.add(ball, ['#4f7a56', '#5a8560', '#466e4c'][i % 3], [x, GROUND + h, z], [0, rand() * 3, 0], [55 + rand() * 45, 70 + rand() * 60, 55], 0.08, rand); og.add(cyl, '#4a3a2c', [x, GROUND + h / 2, z], [0, 0, 0], [8, h, 8]); }
  outside.add(og.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })));
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshStandardMaterial({ color: 0x2f5a5a, roughness: 0.08, metalness: 0.6 }));
  pond.rotation.x = -Math.PI / 2; pond.scale.set(112, 62, 1); pond.position.set(PX, GROUND + 0.6, PZ); outside.add(pond);

  // 部屋の動かない部品をまとめて追加
  room.add(mg.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));

  /* ---------- 風鈴とまう紅葉 ---------- */
  const furin = new THREE.Group(); furin.position.set(60, 183, ENG + 12);
  const strLen = 130;
  const str = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, strLen, 4), std(0xeeeeee)); str.position.y = -strLen / 2; furin.add(str);
  const bell = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, roughness: 0.05, side: THREE.DoubleSide }));
  bell.position.y = -strLen - 4.5; furin.add(bell);
  const tongue = new THREE.Group(); tongue.position.y = -strLen - 4; furin.add(tongue);
  const tstr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 14, 4), std(0xeeeeee)); tstr.position.y = -7; tongue.add(tstr);
  const tanzaku = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 15), std(0xd8403a, 0.9, 0, { side: THREE.DoubleSide })); tanzaku.position.y = -21; tongue.add(tanzaku);
  room.add(furin);
  const leafTex = canvasTex(64, 64, (x) => { x.fillStyle = '#d4502a'; x.beginPath(); for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + (i - 2) * 0.62; x.lineTo(32 + Math.cos(a) * 30, 36 + Math.sin(a) * 30); x.lineTo(32 + Math.cos(a + 0.31) * 12, 36 + Math.sin(a + 0.31) * 12); } x.lineTo(32, 60); x.fill(); });
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.8 });
  const leaves = [];
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), leafMat);
    const L = { m, x: -330 + (rand() - 0.5) * 260, y: GROUND + rand() * 260, z: -740 + (rand() - 0.5) * 240, ph: rand() * 6, v: 12 + rand() * 10 };
    if (i < 6) { L.x = (rand() - 0.5) * 200; L.z = ENG - 30 - rand() * 120; }
    leaves.push(L); outside.add(m);
  }
  anim.push((dt, t) => {
    const wind = Math.sin(t * 0.7) * 0.5 + Math.sin(t * 1.9) * 0.3;
    furin.rotation.z = wind * 0.035; furin.rotation.x = Math.sin(t * 1.1) * 0.02;
    tongue.rotation.z = wind * 0.35 + Math.sin(t * 3.1) * 0.08; tongue.rotation.x = Math.sin(t * 2.3) * 0.18;
    for (const L of leaves) {
      L.y -= L.v * dt; if (L.y < GROUND + 1) L.y = GROUND + 200 + rand() * 80;
      L.m.position.set(L.x + Math.sin(t * 0.9 + L.ph) * 18, L.y, L.z + Math.cos(t * 0.7 + L.ph) * 10);
      L.m.rotation.set(t * 1.3 + L.ph, t * 0.9 + L.ph * 2, t * 0.5);
    }
  });

  /* ---------- 360°写真（庭の代わりに外の景色にする） ---------- */
  const photoGeo = new THREE.SphereGeometry(5000, 96, 48); photoGeo.scale(-1, 1, 1);   // 内側から見る
  const photoMat = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false });
  const photo = new THREE.Mesh(photoGeo, photoMat); photo.visible = false; root.add(photo);

  const gardenSpot = new THREE.Object3D(); gardenSpot.position.set(-150, GROUND + 20, -650); outside.add(gardenSpot);   // 虫の声の場所

  return {
    root, room, outside, photo, furin, gardenSpot,
    update(dt, t) { anim.forEach(f => f(dt, t)); },
    setPhoto(tex) { if (photoMat.map) photoMat.map.dispose(); photoMat.map = tex; photoMat.needsUpdate = true; },
    background: new THREE.Color('#dbe6ee'), fog: new THREE.Fog('#dbe6ee', 800, 7000),
  };
}
