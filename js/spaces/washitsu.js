// 和室: 八畳の真ん中に座っている（目の高さ y=0、畳 y=-80）。音は風・虫の声・風鈴。
import { buildRoom } from '../room.js';

export function build({ mobile }) {
  const R = buildRoom({ mobile });
  let A = null, bus = null, furinSpot = null, gardenSpot = null, nextBug = 2, nextFurin = 4;

  function sound(audio) {
    A = audio; bus = A.bus();
    A.noiseLoop(bus.input, { type: 'pink', filter: 'bandpass', f: 700, q: 0.4, gain: 0.035 });   // そよ風
    furinSpot = A.spot(R.furin, { ref: 120 });
    gardenSpot = A.spot(R.gardenSpot, { ref: 300 });
  }
  function chirp(t) {   // 鈴虫「リーン」: 高い音を細かく震わせる
    const n = 2 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) {
      const w = i * 0.55 + Math.random() * 0.1;
      for (let k = 0; k < 14; k++) A.tone(gardenSpot, { f: 4300 + Math.random() * 60, gain: 0.05, a: 0.004, d: 0.022, when: w + k * 0.026 });
    }
  }
  function ring() {     // 風鈴: 金属らしい、整数倍でない倍音
    const f = 2350 + Math.random() * 80;
    [[1, 0.12, 2.6], [2.76, 0.05, 1.6], [5.4, 0.025, 0.9], [8.9, 0.012, 0.5]].forEach(([m, g, d]) => A.tone(furinSpot, { f: f * m, gain: g, a: 0.002, d }));
  }

  return {
    id: 'washitsu', R, root: R.root, background: R.background, fog: R.fog,
    floorY: -80, ar: 'cover',
    sound,
    enter() { bus && bus.fadeIn(); },
    leave() { bus && bus.fadeOut(); },
    update(dt, t) {
      R.update(dt, t);
      if (!bus) return;
      if (t > nextBug) { chirp(t); nextBug = t + 1.5 + Math.random() * 4; }
      if (t > nextFurin) { ring(); if (Math.random() < 0.4) setTimeout(ring, 250 + Math.random() * 300); nextFurin = t + 5 + Math.random() * 12; }
    },
  };
}
