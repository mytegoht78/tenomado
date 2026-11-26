// 水族館: 海の中に立っている（目の高さ y=0、海底 y=-140）。単位は cm。
// ふだんは海底・水面・光の筋も見える。歩くモード（AR）では海の景色を消し、外カメラの現実の上に生き物だけを浮かべる。
import * as THREE from 'three';
import { rng, canvasTex, speckle, glowTex, merger, lumpy, std } from '../util.js';
import { mergeBufferGeometries } from '../../vendor/jsm/utils/BufferGeometryUtils.js';

const FLOOR = -140;

export function build({ mobile }) {
  const rand = rng(21);
  const root = new THREE.Group();
  const env = new THREE.Group(); root.add(env);     // 海底・水面・光の筋（ARでは隠す）
  const life = new THREE.Group(); root.add(life);   // 生き物（ARでも見せる）
  const anim = [];
  const uTime = { value: 0 };
  const camPos = new THREE.Vector3();

  /* ---------- 光 ---------- */
  root.add(new THREE.HemisphereLight(0xa8e0ff, 0x10303e, 1.0));
  const sun = new THREE.DirectionalLight(0xd8f4ff, 1.2); sun.position.set(200, 1000, -300); root.add(sun);

  /* ---------- 水の色（上ほど明るい） ---------- */
  const sky = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `varying vec3 vP;
      void main(){
        float y = vP.y;
        vec3 deep = vec3(0.004, 0.035, 0.07), mid = vec3(0.02, 0.17, 0.27), top = vec3(0.25, 0.62, 0.78);
        vec3 c = mix(deep, mid, smoothstep(-0.6, 0.15, y));
        c = mix(c, top, smoothstep(0.35, 0.98, y));
        gl_FragColor = vec4(c, 1.);
        #include <encodings_fragment>
      }`,
  }));
  sky.renderOrder = -10; env.add(sky);

  /* ---------- 海底 ---------- */
  const sand = canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#a8996f'; x.fillRect(0, 0, w, h); speckle(x, w, h, 9000, ['#9a8a60', '#b8a87e', '#8a7a52', '#c2b48e'], 2, rand, 0.8); }, { repeat: [40, 40] });
  const floorGeo = new THREE.PlaneGeometry(9000, 9000, 90, 90); floorGeo.rotateX(-Math.PI / 2);
  { const p = floorGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
      const hgt = (Math.sin(x * 0.004) * Math.cos(z * 0.0033) * 40 + Math.sin(x * 0.011 + z * 0.007) * 12) * Math.min(1, Math.max(0, (r - 250) / 900));
      p.setY(i, FLOOR + hgt - Math.max(0, r - 2500) * 0.12);
    }
    floorGeo.computeVertexNormals(); }
  env.add(new THREE.Mesh(floorGeo, std(0xffffff, 1, 0, { map: sand })));

  // ゆらめく光の網（コースティクス）: ずらした2枚を重ねる
  const causTex = canvasTex(256, 256, (x, w, h) => {
    const pts = Array.from({ length: 22 }, () => [rand() * w, rand() * h]);
    const img = x.createImageData(w, h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let d1 = 1e9, d2 = 1e9;
      for (const [px, py] of pts) for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
        const d = Math.hypot(i - px - ox * w, j - py - oy * h);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const v = Math.max(0, 1 - (d2 - d1) / 7) ** 2 * 255, k = (j * w + i) * 4;
      img.data[k] = v * 0.85; img.data[k + 1] = v; img.data[k + 2] = v; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
  }, { repeat: [14, 14] });
  const causMats = [0, 1].map(i => {
    const t = causTex.clone(); t.needsUpdate = true; t.repeat.set(i ? 11 : 14, i ? 11 : 14);
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false });
  });
  causMats.forEach((m, i) => {
    const g = floorGeo.clone(); g.translate(0, 0.6 + i * 0.4, 0);
    env.add(new THREE.Mesh(g, m));
  });
  anim.push((dt, t) => {
    causMats[0].map.offset.set(t * 0.012, t * 0.007);
    causMats[1].map.offset.set(-t * 0.009, t * 0.011);
  });

  // 岩・サンゴ・イソギンチャク（動かないので1つにまとめる）
  const mg = merger();
  const rockCols = ['#5a6460', '#6b6a5c', '#4f5a5a', '#77705e'];
  const coralCols = ['#ff7a6b', '#ff9e57', '#c86bd6', '#f05f8e', '#ffd166', '#7fd1b9'];
  const cyl = new THREE.CylinderGeometry(0.6, 1, 1, 6), ball = new THREE.SphereGeometry(1, 8, 6);
  const groundY = (x, z) => { const r = Math.hypot(x, z); return FLOOR + (Math.sin(x * 0.004) * Math.cos(z * 0.0033) * 40 + Math.sin(x * 0.011 + z * 0.007) * 12) * Math.min(1, Math.max(0, (r - 250) / 900)); };
  for (let i = 0; i < 70; i++) {
    const a = rand() * Math.PI * 2, r = 280 + rand() ** 0.7 * 2600, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 25 + rand() * 120;
    mg.add(lumpy(1, 0.3, i * 1.7), rockCols[i % 4], [x, groundY(x, z) + s * 0.2, z], [rand(), rand() * 6, rand()], [s * (1 + rand() * 0.6), s * 0.6, s], 0.15, rand);
    // 岩のまわりにサンゴ
    const n = 2 + (rand() * 5 | 0);
    for (let k = 0; k < n; k++) {
      const cx = x + (rand() - 0.5) * s * 2.4, cz = z + (rand() - 0.5) * s * 2.4, cy = groundY(cx, cz), col = coralCols[(rand() * coralCols.length) | 0];
      if (rand() < 0.5) {   // 枝サンゴ
        for (let b = 0; b < 6; b++) {
          const h = 15 + rand() * 30, tx = (rand() - 0.5) * 0.9, tz = (rand() - 0.5) * 0.9;
          mg.add(cyl, col, [cx + tx * h * 0.4, cy + h / 2, cz + tz * h * 0.4], [tx, 0, tz], [2.2, h, 2.2], 0.12, rand);
          mg.add(ball, col, [cx + tx * h * 0.9, cy + h, cz + tz * h * 0.9], [0, 0, 0], 3, 0.12, rand);
        }
      } else {              // まるいサンゴ・イソギンチャク
        const r2 = 8 + rand() * 18;
        mg.add(ball, col, [cx, cy + r2 * 0.3, cz], [0, 0, 0], [r2, r2 * 0.6, r2], 0.15, rand);
      }
    }
  }
  env.add(mg.build(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));

  // 昆布の林（シェーダーで揺らす）
  {
    const parts = [];
    for (let i = 0; i < (mobile ? 45 : 70); i++) {
      const a = -0.6 + rand() * 1.4, r = 380 + rand() * 1300, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 250 + rand() * 450;
      const g = new THREE.PlaneGeometry(14 + rand() * 10, h, 1, 12);
      g.translate(0, h / 2, 0); g.rotateY(rand() * Math.PI);
      const n = g.attributes.position.count, hg = new Float32Array(n), ph = new Float32Array(n), col = new Float32Array(n * 3);
      const c = new THREE.Color().setHSL(0.2 + rand() * 0.08, 0.55, 0.22 + rand() * 0.1);
      for (let k = 0; k < n; k++) {
        hg[k] = g.attributes.position.getY(k) / h; ph[k] = i * 1.37;
        col[k * 3] = c.r * (0.7 + hg[k] * 0.5); col[k * 3 + 1] = c.g * (0.7 + hg[k] * 0.5); col[k * 3 + 2] = c.b;
      }
      g.translate(x, groundY(x, z), z);
      g.setAttribute('hgt', new THREE.BufferAttribute(hg, 1)); g.setAttribute('phase', new THREE.BufferAttribute(ph, 1)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.deleteAttribute('uv');
      parts.push(g);
    }
    const kelpMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 });
    kelpMat.onBeforeCompile = sh => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime; attribute float hgt; attribute float phase;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float k = pow(hgt, 1.6);
        transformed.x += (sin(uTime * 0.7 + phase) * 45. + sin(uTime * 1.9 + phase * 2. + hgt * 5.) * 10.) * k;
        transformed.z += cos(uTime * 0.55 + phase * 1.3) * 30. * k;`);
    };
    env.add(new THREE.Mesh(mergeBufferGeometries(parts), kelpMat));
  }

  // 光の筋（いつもこちらを向く板）
  const rayTex = canvasTex(64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    const gx = x.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = gx; x.fillRect(0, 0, w, h);
  });
  const rays = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(60 + rand() * 140, 1500), new THREE.MeshBasicMaterial({ map: rayTex, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xbfeaff }));
    const a = rand() * Math.PI * 2, r = 200 + rand() * 1400;
    m.position.set(Math.cos(a) * r, FLOOR + 750, Math.sin(a) * r);
    m.userData.ph = rand() * 10; rays.push(m); env.add(m);
  }
  anim.push((dt, t) => rays.forEach(m => {
    m.rotation.set(0, Math.atan2(camPos.x - m.position.x, camPos.z - m.position.z), 0.12 + Math.sin(t * 0.2 + m.userData.ph) * 0.05);
    m.material.opacity = 0.07 + 0.07 * (0.5 + 0.5 * Math.sin(t * 0.35 + m.userData.ph));
  }));

  // 水面（下から見上げる）
  const surfMap = causTex.clone(); surfMap.needsUpdate = true; surfMap.wrapS = surfMap.wrapT = THREE.RepeatWrapping;
  const surfMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { map: { value: surfMap }, uTime },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform sampler2D map; uniform float uTime; varying vec2 vU;
      void main(){
        float c = texture2D(map, vU * 26. + vec2(uTime * 0.02, -uTime * 0.012)).r * texture2D(map, vU * 19. - vec2(uTime * 0.016, uTime * 0.02)).r * 1.6;
        float fade = 1. - smoothstep(0.05, 0.45, length(vU - 0.5));   // 遠くほど消える（水面の端を見せない）
        gl_FragColor = vec4(vec3(0.55, 0.85, 1.) * (0.12 + c) * fade * 0.35, 1.);
      }`,
  });
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), surfMat); surf.rotation.x = Math.PI / 2; surf.position.y = FLOOR + 1100; env.add(surf);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(230,250,255,1)', 'rgba(120,200,240,0)'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
  sunGlow.scale.set(2200, 2200, 1); sunGlow.position.set(200, FLOOR + 1080, -300); env.add(sunGlow);

  /* ---------- マリンスノーと泡（ARでも見せる） ---------- */
  const dot = glowTex('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const SN = mobile ? 700 : 1200, BOX = 1400;
  const snowPos = new Float32Array(SN * 3);
  for (let i = 0; i < SN * 3; i++) snowPos[i] = (rand() - 0.5) * BOX;
  const snowGeo = new THREE.BufferGeometry(); snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ map: dot, size: 2.2, color: 0xdff4ff, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  snow.frustumCulled = false; life.add(snow);
  anim.push((dt, t) => {
    // カメラのまわりの箱の中をゆっくり漂う（箱から出たら反対側へ）
    for (let i = 0; i < SN; i++) {
      let y = snowPos[i * 3 + 1] - dt * (2 + (i % 5));
      snowPos[i * 3] += Math.sin(t * 0.3 + i) * dt * 2;
      for (let k = 0; k < 3; k++) {
        let v = k === 1 ? y : snowPos[i * 3 + k];
        const c = k === 0 ? camPos.x : k === 1 ? camPos.y : camPos.z;
        if (v - c > BOX / 2) v -= BOX; else if (v - c < -BOX / 2) v += BOX;
        snowPos[i * 3 + k] = v;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;
  });

  const bubbleSpots = [[-260, -320], [380, 160], [-120, 520]].map(([x, z]) => {
    const o = new THREE.Object3D(); o.position.set(x, FLOOR + 30, z); life.add(o); return o;
  });
  const BN = 36, bubPos = new Float32Array(bubbleSpots.length * BN * 3), bub = [];
  bubbleSpots.forEach((o, s) => { for (let i = 0; i < BN; i++) bub.push({ s, y: rand() * 600, x: 0, z: 0, v: 40 + rand() * 50, ph: rand() * 6 }); });
  const bubGeo = new THREE.BufferGeometry(); bubGeo.setAttribute('position', new THREE.BufferAttribute(bubPos, 3));
  const bubTex = canvasTex(64, 64, (x, w) => { x.strokeStyle = 'rgba(255,255,255,.95)'; x.lineWidth = 4; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 6, 0, 7); x.stroke(); x.fillStyle = 'rgba(255,255,255,.25)'; x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(w * 0.38, w * 0.36, 5, 0, 7); x.fill(); });
  const bubbles = new THREE.Points(bubGeo, new THREE.PointsMaterial({ map: bubTex, size: 4, color: 0xe8fbff, transparent: true, depthWrite: false }));
  bubbles.frustumCulled = false; life.add(bubbles);
  anim.push((dt, t) => bub.forEach((b, i) => {
    b.y += b.v * dt; if (b.y > 650) b.y = 0;
    const o = bubbleSpots[b.s].position;
    bubPos[i * 3] = o.x + Math.sin(t * 3 + b.ph) * 3 + Math.sin(b.ph * 7) * 6; bubPos[i * 3 + 1] = o.y + b.y; bubPos[i * 3 + 2] = o.z + Math.cos(t * 2.6 + b.ph) * 3 + Math.cos(b.ph * 5) * 6;
    bubGeo.attributes.position.needsUpdate = true;
  }));

  /* ---------- クラゲ ---------- */
  const jellyMat = (col) => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { col: { value: new THREE.Color(col) }, uTime, uFade: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float uTime; uniform float uFade; varying vec3 vN; varying vec3 vV; varying float vY;
      void main(){
        float f = 1. - abs(dot(normalize(vN), normalize(vV)));
        float a = 0.08 + pow(f, 2.2) * 0.85;
        float ring = smoothstep(0.08, 0.0, abs(vY - 0.35)) * 0.35;   // 内側の輪
        vec3 c = col * (a + ring) + vec3(1.) * pow(f, 6.) * 0.25;
        gl_FragColor = vec4(c * uFade, 1.);
      }`,
  });
  const JN = mobile ? 12 : 16, TN = 10, PN = 11;
  const jellyCols = ['#8fd8ff', '#ffa6d8', '#c3a6ff', '#9fffe0', '#ffd0a0'];
  const bellGeo = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const jellies = [];
  const place = (j, first) => {
    const a = rand() * Math.PI * 2, r = first && jellies.length < 4 ? 110 + rand() * 120 : 160 + rand() * 700;
    j.g.position.set(camPos.x + Math.cos(a) * r, first ? -90 + rand() * 240 : -150 - rand() * 60, camPos.z + Math.sin(a) * r);
    j.vy = 0;
  };
  for (let i = 0; i < JN; i++) {
    const s = 9 + rand() * 16, col = jellyCols[i % jellyCols.length];
    const g = new THREE.Group(), bell = new THREE.Mesh(bellGeo, jellyMat(col));
    bell.scale.set(s, s * 0.8, s); g.add(bell);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: col, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.set(s * 1.4, s * 1.4, 1); core.position.y = s * 0.3; g.add(core);
    g.rotation.set((rand() - 0.5) * 0.4, 0, (rand() - 0.5) * 0.4);
    const j = { g, bell, core, fade: 1, s, col: new THREE.Color(col), ph: rand() * 10, sp: 1.3 + rand() * 0.8, vy: 0, len: s * (2.5 + rand() * 3) };
    jellies.push(j); place(j, true); life.add(g);
  }
  const tPos = new Float32Array(JN * TN * (PN - 1) * 2 * 3), tCol = new Float32Array(tPos.length);
  const tGeo = new THREE.BufferGeometry();
  tGeo.setAttribute('position', new THREE.BufferAttribute(tPos, 3)); tGeo.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
  const tent = new THREE.LineSegments(tGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  tent.frustumCulled = false; life.add(tent);
  const v3 = new THREE.Vector3();
  anim.push((dt, t) => {
    let w = 0;
    for (const j of jellies) {
      const p = t * j.sp + j.ph, c = Math.pow(Math.max(0, Math.sin(p)), 3);   // 傘をすぼめる強さ
      j.bell.scale.set(j.s * (1 - 0.2 * c), j.s * 0.8 * (1 + 0.15 * c), j.s * (1 - 0.2 * c));
      j.vy += (c * 28 - 6) * dt; j.vy *= Math.exp(-dt * 1.2);
      const up = v3.set(0, 1, 0).applyQuaternion(j.g.quaternion);
      j.g.position.addScaledVector(up, j.vy * dt);
      j.g.position.x += Math.sin(t * 0.1 + j.ph) * dt * 4;
      const dx = j.g.position.x - camPos.x, dz = j.g.position.z - camPos.z;
      if (Math.hypot(dx, dz) > 1000 || j.g.position.y > 450) place(j, false);
      // カメラのすぐそばでは、そっと離れて薄くなる（近すぎると光る傘が画面いっぱいに広がるため）
      const dy = j.g.position.y - camPos.y, d = Math.hypot(dx, dy, dz), near = j.s * 2 + 40;
      if (d < near && d > 0.01) { const k = (near - d) * dt * 1.5 / d; j.g.position.x += dx * k; j.g.position.y += dy * k; j.g.position.z += dz * k; }
      j.fade = Math.min(1, Math.max(0, (d - j.s * 1.2) / (j.s * 2 + 20)));
      j.bell.material.uniforms.uFade.value = j.fade; j.core.material.opacity = 0.55 * j.fade;
      j.g.updateMatrixWorld();
      // 触手: 傘のふちから垂れて、ゆらゆら（上に進むほど後ろに伸びる）
      for (let k = 0; k < TN; k++) {
        const a = k / TN * Math.PI * 2, rr = j.s * (1 - 0.2 * c) * 0.92;
        let px = Math.cos(a) * rr, py = 0, pz = Math.sin(a) * rr;
        const seg = j.len / (PN - 1);
        for (let m = 1; m < PN; m++) {
          const nx = px * 0.96 + Math.sin(t * 1.3 + m * 0.6 + a * 3) * m * 0.35, nz = pz * 0.96 + Math.cos(t * 1.1 + m * 0.5 + a * 2) * m * 0.35;
          const ny = py - seg * (1 + Math.max(0, j.vy) * 0.01);
          for (const [x, y, z, mm] of [[px, py, pz, m - 1], [nx, ny, nz, m]]) {
            v3.set(x, y, z).applyMatrix4(j.g.matrixWorld);
            tPos[w] = v3.x; tPos[w + 1] = v3.y; tPos[w + 2] = v3.z;
            const f = (1 - mm / PN) * 0.7 * j.fade;
            tCol[w] = j.col.r * f; tCol[w + 1] = j.col.g * f; tCol[w + 2] = j.col.b * f;
            w += 3;
          }
          px = nx; py = ny; pz = nz;
        }
      }
    }
    tGeo.attributes.position.needsUpdate = true; tGeo.attributes.color.needsUpdate = true;
  });

  /* ---------- 魚の群れ ---------- */
  function fishGeo(kind) {
    const body = new THREE.SphereGeometry(1, 12, 8); body.scale(0.32, kind === 'trop' ? 0.75 : 0.42, 1);
    const tail = new THREE.BufferGeometry();
    tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.85, 0, 0.55, -1.55, 0, -0.55, -1.55], 3));
    tail.computeVertexNormals();
    const fin = new THREE.BufferGeometry();
    fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.3, 0.3, 0, kind === 'trop' ? 1.1 : 0.62, -0.4, 0, 0.25, -0.6], 3));
    fin.computeVertexNormals();
    const bn = body.toNonIndexed(); bn.deleteAttribute('uv');
    const g = mergeBufferGeometries([bn, tail, fin]);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), z = p.getZ(i);
      if (kind === 'trop') {
        const stripe = Math.abs(Math.sin(z * 3.2 + 0.6)) < 0.28;
        c.set(stripe ? '#1b1d2a' : (y > 0.4 || z < -0.8 ? '#ffcc2e' : '#fff1b0'));
      } else c.set(y > 0.08 ? '#2d5f86' : y > -0.12 ? '#9fc6db' : '#e8f2f6');
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  function wiggleMat(metal) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: metal, side: THREE.DoubleSide });
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = uTime;
      sh.vertexShader = 'uniform float uTime; attribute float aPhase;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        float bend = max(0.0, 0.3 - transformed.z);
        transformed.x += sin(uTime * 11.0 + aPhase - transformed.z * 2.0) * 0.16 * bend;`);
    };
    return m;
  }
  const schools = [];
  function school({ n, size, kind, radius, height, speed, spread, ph }) {
    const geo = fishGeo(kind);
    const phase = new Float32Array(n); for (let i = 0; i < n; i++) phase[i] = rand() * 20;
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    const mesh = new THREE.InstancedMesh(geo, wiggleMat(kind === 'trop' ? 0.05 : 0.45), n);
    mesh.frustumCulled = false;
    const fish = [];
    for (let i = 0; i < n; i++) {
      const o = new THREE.Vector3((rand() - 0.5) * spread[0], (rand() - 0.5) * spread[1], (rand() - 0.5) * spread[2]);
      fish.push({ o, p: new THREE.Vector3(), v: new THREE.Vector3(0, 0, 1), d: new THREE.Vector3(), s: size * (0.8 + rand() * 0.4), w: rand() * 6 });
    }
    const S = { mesh, fish, radius, height, speed, ph, first: true };
    schools.push(S); life.add(mesh);
  }
  school({ n: mobile ? 70 : 110, size: 7, kind: 'sard', radius: 420, height: 10, speed: 0.16, spread: [160, 70, 260], ph: 0 });
  school({ n: mobile ? 22 : 30, size: 11, kind: 'trop', radius: 260, height: -70, speed: -0.12, spread: [120, 50, 140], ph: 2 });
  const dummy = new THREE.Object3D(), ctr = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), tgt = new THREE.Vector3(), push = new THREE.Vector3();
  anim.push((dt, t) => {
    for (const S of schools) {
      const th = t * S.speed + S.ph, R = S.radius * (1 + 0.25 * Math.sin(t * 0.07 + S.ph));
      ctr.set(Math.cos(th) * R, S.height + Math.sin(t * 0.23 + S.ph) * 50, Math.sin(th) * R);
      dir.set(-Math.sin(th), 0, Math.cos(th)).multiplyScalar(Math.sign(S.speed));
      side.set(dir.z, 0, -dir.x);
      for (let fi = 0; fi < S.fish.length; fi++) {
        const f = S.fish[fi];
        tgt.copy(ctr).addScaledVector(side, f.o.x).addScaledVector(dir, f.o.z);
        tgt.y += f.o.y + Math.sin(t * 0.8 + f.w) * 6;
        // 近づくと逃げる
        push.copy(f.p).sub(camPos); const d = push.length();
        if (d < 140 && d > 1) push.multiplyScalar((140 - d) / d * 1.4); else push.set(0, 0, 0);
        f.d.lerp(push, Math.min(1, dt * (push.lengthSq() > f.d.lengthSq() ? 5 : 0.8)));
        tgt.add(f.d);
        if (S.first) f.p.copy(tgt);
        const prev = dummy.position.copy(f.p);
        f.p.lerp(tgt, Math.min(1, dt * 2.2));
        const vel = prev.sub(f.p).negate();
        if (vel.lengthSq() > 1e-6) f.v.lerp(vel.normalize(), Math.min(1, dt * 6));
        dummy.position.copy(f.p); dummy.lookAt(tgt.copy(f.p).add(f.v)); dummy.scale.setScalar(f.s);
        dummy.updateMatrix(); S.mesh.setMatrixAt(fi, dummy.matrix);
      }
      S.first = false;
      S.mesh.instanceMatrix.needsUpdate = true;
    }
  });

  /* ---------- クジラ（ザトウクジラ風） ---------- */
  const whale = new THREE.Group(); life.add(whale);
  {
    const L = 1400;
    const prof = [[0, 0.004], [0.06, 0.022], [0.16, 0.045], [0.3, 0.078], [0.45, 0.1], [0.6, 0.11], [0.72, 0.104], [0.83, 0.088], [0.91, 0.068], [0.96, 0.045], [0.99, 0.02], [1, 0]];
    const pts = []; for (let i = 0; i <= 40; i++) {
      const s = i / 40; let k = 1; while (k < prof.length - 1 && prof[k][0] < s) k++;
      const [s0, r0] = prof[k - 1], [s1, r1] = prof[k], u = (s - s0) / Math.max(1e-6, s1 - s0);
      pts.push(new THREE.Vector2((r0 + (r1 - r0) * (0.5 - Math.cos(u * Math.PI) / 2)) * L, s * L));
    }
    const g = new THREE.LatheGeometry(pts, 28); g.rotateX(Math.PI / 2); g.scale(1, 0.82, 1); g.translate(0, 0, -L * 0.55);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), s = (z + L * 0.55) / L;
      const r = Math.hypot(x, y / 0.82) || 1, ny = y / 0.82 / r, phi = Math.atan2(x, -y);
      const belly = ny < -0.25 && s > 0.45, groove = belly && Math.cos(phi * 40) > 0.55;
      c.set(belly ? (groove ? '#7c8a94' : '#d6dee2') : ny < 0.1 ? '#3b4954' : '#1f2b35');
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 });
    whale.add(new THREE.Mesh(g, skin));
    const finMat = std(0x9aa6ad, 0.6);
    const fins = [-1, 1].map(sd => {
      const pivot = new THREE.Group(); pivot.position.set(sd * L * 0.09, -L * 0.04, L * 0.16); whale.add(pivot);
      const f = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8), finMat); f.scale.set(230, 6, 38); f.position.set(sd * 215, 0, -40); f.rotation.y = sd * 0.35;
      pivot.add(f); pivot.rotation.set(0, sd * 0.5, sd * -0.85); return pivot;
    });
    const fluke = new THREE.Group(); fluke.position.set(0, 0, -L * 0.55); whale.add(fluke);
    const sh = new THREE.Shape(); sh.moveTo(0, 20); sh.bezierCurveTo(90, 10, 200, -20, 240, -110); sh.bezierCurveTo(170, -90, 80, -95, 0, -60);
    sh.bezierCurveTo(-80, -95, -170, -90, -240, -110); sh.bezierCurveTo(-200, -20, -90, 10, 0, 20);
    const fg = new THREE.ShapeGeometry(sh, 16); fg.rotateX(-Math.PI / 2);
    fluke.add(new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0x26323c, roughness: 0.6, side: THREE.DoubleSide })));
    const eyeM = std(0x0a0a0a, 0.3);
    [-1, 1].forEach(sd => { const e = new THREE.Mesh(new THREE.SphereGeometry(5, 8, 6), eyeM); e.position.set(sd * L * 0.085, -L * 0.02, L * 0.28); whale.add(e); });
    anim.push((dt, t) => {
      const th = t * 0.075 + 1.2, R = 1250;
      whale.position.set(Math.cos(th) * R, 420 + Math.sin(t * 0.11) * 150, Math.sin(th) * R);
      dir.set(-Math.sin(th), Math.cos(t * 0.11) * 0.11 * 150 / (0.075 * R), Math.cos(th));
      whale.lookAt(tgt.copy(whale.position).add(dir));
      whale.rotateZ(-0.12);
      fluke.rotation.x = Math.sin(t * 0.9) * 0.3;
      fins.forEach((f, i) => { f.rotation.x = Math.sin(t * 0.5 + i) * 0.12; });
    });
  }

  /* ---------- マンタ ---------- */
  const manta = new THREE.Group(); life.add(manta);
  {
    const W = 380, LM = 230;
    const g = new THREE.PlaneGeometry(2, 2, 28, 14); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, base = [];
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = -p.getZ(i);   // v: 前が +1
      const vv = (v - 0.05) / 0.95, hw = Math.max(0.02, Math.pow(Math.max(0, 1 - Math.pow(Math.abs(vv), 1.7)), 0.75) * (v > 0.55 ? 0.6 + (1 - v) * 0.9 : 1));
      const x = u * hw * W / 2, z = v * LM / 2 - Math.pow(Math.abs(u * hw), 2) * 60;   // 翼の先は後ろへ
      base.push([x, z]); p.setXYZ(i, x, 0, z);
    }
    const top = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.6, side: THREE.FrontSide, emissive: 0x0e151c }));
    const bot = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xe4eaee, roughness: 0.6, side: THREE.BackSide, emissive: 0x5d6d76 }));
    manta.add(top, bot);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2, 130, 5), std(0x23292f, 0.6)); tail.rotation.x = Math.PI / 2; tail.position.z = -LM / 2 - 60; manta.add(tail);
    [-1, 1].forEach(sd => { const h = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), std(0x23292f, 0.6)); h.scale.set(6, 4, 22); h.position.set(sd * 28, 0, LM / 2 + 6); manta.add(h); });
    anim.push((dt, t) => {
      for (let i = 0; i < p.count; i++) {
        const [x, z] = base[i], ax = Math.abs(x) / (W / 2);
        p.setY(i, Math.sin(t * 1.5 - ax * 1.8) * Math.pow(ax, 1.5) * 40 + Math.sin(z * 0.02 + t) * 2);
      }
      p.needsUpdate = true; g.computeVertexNormals();
      const th = -t * 0.11 + 4, R = 620;
      manta.position.set(Math.cos(th) * R, 60 + Math.sin(t * 0.17) * 40 + Math.sin(t * 1.5) * 6, Math.sin(th) * R);
      dir.set(Math.sin(th), 0, -Math.cos(th));
      manta.lookAt(tgt.copy(manta.position).add(dir));
      manta.rotateZ(0.18);
    });
  }

  /* ---------- AR のときの水の色（画面の前に薄く重ねる） ---------- */
  const tint = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uTime },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `uniform float uTime; varying vec2 vU;
      void main(){
        vec2 p = vU * 9.;
        float c = sin(p.x + uTime * 0.7 + sin(p.y * 1.3 + uTime)) * sin(p.y * 1.1 - uTime * 0.5 + sin(p.x * 0.9));
        float a = 0.16 + 0.05 * smoothstep(0.6, 1., c) + 0.1 * (1. - vU.y);
        gl_FragColor = vec4(0.05, 0.38, 0.58, a);
      }`,
  }));
  tint.matrixAutoUpdate = false; tint.renderOrder = 999; tint.frustumCulled = false; tint.visible = false; root.add(tint);
  const offs = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, -0.05), new THREE.Quaternion(), new THREE.Vector3(0.5, 0.5, 1));

  /* ---------- 音 ---------- */
  let A = null, bus = null, whaleIn = null, bubbleIns = [], nextSong = 6, nextBub = 1, bed = null;
  function sound(audio) {
    A = audio; bus = A.bus();
    bed = A.noiseLoop(bus.input, { type: 'brown', f: 320, gain: 0.3 });
    A.noiseLoop(bus.input, { type: 'brown', f: 90, gain: 0.25 });
    const wsp = A.spot(whale, { ref: 700, rolloff: 0.8 });
    whaleIn = A.reverb(wsp, 3.5, 0.7);
    bubbleIns = bubbleSpots.map(o => A.spot(o, { ref: 120 }));
  }
  function song() {
    const c = A.ctx, t0 = c.currentTime, base = 150 + Math.random() * 140;
    const notes = 1 + (Math.random() * 3 | 0);
    for (let n = 0; n < notes; n++) {
      const t = t0 + n * (2.2 + Math.random()), dur = 1.6 + Math.random() * 1.8;
      const o = c.createOscillator(), o2 = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(), lp = c.createBiquadFilter();
      o.type = 'sine'; o2.type = 'triangle';
      const b = base * (0.8 + Math.random() * 0.6), up = b * (1.3 + Math.random() * 0.9), end = b * (0.7 + Math.random() * 0.5);
      [o, o2].forEach((oo, i) => { const m = i ? 2 : 1; oo.frequency.setValueAtTime(b * m, t); oo.frequency.linearRampToValueAtTime(up * m, t + dur * 0.4); oo.frequency.linearRampToValueAtTime(end * m, t + dur); });
      lfo.frequency.value = 4 + Math.random() * 3; lg.gain.value = b * 0.025; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
      lp.type = 'lowpass'; lp.frequency.value = 1400;
      const g2 = c.createGain(); g2.gain.value = 0.25;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.35, t + dur * 0.8); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(lp); o2.connect(g2).connect(lp); lp.connect(g).connect(whaleIn);
      [o, o2, lfo].forEach(x => { x.start(t); x.stop(t + dur + 0.1); });
    }
  }

  let inAR = false;
  return {
    id: 'aquarium', root, background: new THREE.Color('#06324a'), fog: new THREE.Fog('#0a4a6a', 150, 2600),
    floorY: FLOOR, ar: 'pass',
    sound,
    enter() { bus && bus.fadeIn(); },
    leave() { bus && bus.fadeOut(); tint.visible = false; },
    onAR(on) { inAR = on; env.visible = !on; tint.visible = on; },
    update(dt, t, ctx) {
      uTime.value = t;
      camPos.copy(ctx.camPos);
      anim.forEach(f => f(dt, t));
      if (inAR && ctx.viewCam) { tint.matrix.multiplyMatrices(ctx.viewCam.matrixWorld, offs); tint.matrixWorldNeedsUpdate = true; tint.visible = true; }
      if (!bus) return;
      if (bed) bed.filter.frequency.value = 300 + Math.sin(t * 0.13) * 90;
      if (t > nextSong) { song(); nextSong = t + 14 + Math.random() * 18; }
      if (t > nextBub) {
        const inp = bubbleIns[(Math.random() * bubbleIns.length) | 0], n = 2 + (Math.random() * 5 | 0);
        for (let i = 0; i < n; i++) A.tone(inp, { f: 350 + Math.random() * 400, f2: 900 + Math.random() * 900, gain: 0.08, a: 0.004, d: 0.06, when: i * (0.05 + Math.random() * 0.12) });
        nextBub = t + 0.6 + Math.random() * 2.5;
      }
    },
  };
}
