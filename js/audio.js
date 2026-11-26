// 音: すべてその場で合成する（音のファイルは使わない）。
// 立体音響は three の AudioListener / PositionalAudio（カメラに耳を付ける）。
import * as THREE from 'three';

export function createAudio(cam) {
  let listener = null, ctx = null, vol = 0.7, on = true;
  const noise = {};

  function init() {
    if (!listener) {
      listener = new THREE.AudioListener();
      cam.add(listener);
      ctx = listener.context;
      apply();
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function apply() { if (listener) listener.setMasterVolume(on ? vol : 0); }
  // 画面を離れたら音を止める
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });

  // ノイズ（白・ピンク・ブラウン）を作っておく
  function noiseBuf(type = 'white') {
    if (noise[type]) return noise[type];
    const n = ctx.sampleRate * 3, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let l = 0, b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; }
      else if (type === 'pink') { b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; d[i] = (b0 + b1 + b2 + w * 0.02) * 2.2; }
      else d[i] = w;
    }
    return (noise[type] = b);
  }

  // 空間ごとの音のまとまり（切り替えでフェードする）
  function bus() {
    const g = ctx.createGain(); g.gain.value = 0; g.connect(listener.getInput());
    const loops = [];
    return {
      input: g,
      fadeIn(s = 1.5) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(1, ctx.currentTime, s / 3); },
      fadeOut(s = 0.8) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, s / 3); },
      loops,
    };
  }

  // 鳴りっぱなしのノイズ（フィルター付き）
  function noiseLoop(dest, { type = 'brown', filter = 'lowpass', f = 400, q = 0.7, gain = 0.1 } = {}) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(type); s.loop = true;
    s.playbackRate.value = 0.9 + Math.random() * 0.2;
    const fl = ctx.createBiquadFilter(); fl.type = filter; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(fl).connect(g).connect(dest); s.start(ctx.currentTime + Math.random() * 0.1);
    return { src: s, filter: fl, gain: g };
  }

  // 短いノイズの音（足音・泡・カチッなど）
  function noiseHit(dest, { type = 'white', filter = 'bandpass', f = 1000, f2 = null, q = 1, gain = 0.3, a = 0.005, d = 0.1, when = 0 } = {}) {
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(type);
    const fl = ctx.createBiquadFilter(); fl.type = filter; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
    if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + a + d);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    s.connect(fl).connect(g).connect(dest);
    s.start(t, Math.random() * 2); s.stop(t + a + d + 0.05);
  }

  // 音程のある音（減衰つき）
  function tone(dest, { type = 'sine', f = 440, f2 = null, gain = 0.2, a = 0.01, d = 0.5, when = 0, detune = 0, curve = 'exp' } = {}) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
    if (f2) { if (curve === 'exp') o.frequency.exponentialRampToValueAtTime(f2, t + a + d); else o.frequency.linearRampToValueAtTime(f2, t + a + d); }
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    o.connect(g).connect(dest); o.start(t); o.stop(t + a + d + 0.05);
    return o;
  }

  // 響き（簡単な残響）
  function reverb(dest, seconds = 2.5, wet = 0.5) {
    const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); }
    const cv = ctx.createConvolver(); cv.buffer = b;
    const inp = ctx.createGain(), dry = ctx.createGain(), w = ctx.createGain();
    dry.gain.value = 1 - wet * 0.5; w.gain.value = wet;
    inp.connect(dry).connect(dest); inp.connect(cv).connect(w).connect(dest);
    return inp;
  }

  // 場所のある音（物に付けると、その方向から聞こえる）
  function spot(obj, { ref = 150, rolloff = 1, max = 100000 } = {}) {
    const pa = new THREE.PositionalAudio(listener);
    const inp = ctx.createGain();
    pa.setNodeSource(inp);
    pa.setRefDistance(ref); pa.setRolloffFactor(rolloff); pa.setMaxDistance(max); pa.setDistanceModel('inverse');
    obj.add(pa);
    return inp;
  }

  return {
    init, bus, noiseLoop, noiseHit, tone, reverb, spot, noiseBuf,
    get ready() { return !!listener && ctx.state === 'running'; },
    get ctx() { return ctx; },
    get on() { return on; }, set on(v) { on = v; apply(); },
    get vol() { return vol; }, set vol(v) { vol = v; apply(); },
  };
}
