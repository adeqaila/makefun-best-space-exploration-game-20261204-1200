// The star map: 12 sites on 3 rings around the dying star, the solar wind, and the
// starfield. Pure data and math — no drawing, no browser — so the same module runs
// in the game, in the screenshot director and in the Node tests.
import { COUNTDOWN, FIELD, MAW, WIND } from './config.js';

/** The 12 sites worth reaching: name, ring, data value, kind, colour. */
export const SITE_DEFS = [
  // Ring 1 — close to the Maw, cheap data, hot gravity (r = 230).
  { name: 'VELA-1', ring: 1, data: 20, kind: 'moon', color: '#c9d4ff' },
  { name: 'KESTREL ROCK', ring: 1, data: 20, kind: 'asteroid', color: '#b8a88a' },
  { name: 'EMBER DRIFT', ring: 1, data: 20, kind: 'derelict', color: '#e08a5a' },
  // Ring 2 — the patrol ring (r = 300).
  { name: 'THRENOS', ring: 2, data: 35, kind: 'planet', color: '#6fc98a' },
  { name: 'HALCYON GATE', ring: 2, data: 35, kind: 'station', color: '#7fe7ff' },
  { name: 'PALE LANTERN', ring: 2, data: 35, kind: 'moon', color: '#e8e4d0' },
  { name: 'SCRAPJACK YARD', ring: 2, data: 35, kind: 'derelict', color: '#d08a8a' },
  // Ring 3 — far out, rich data, long burns (r = 430).
  { name: 'THE FAR CHOIR', ring: 3, data: 55, kind: 'planet', color: '#b48cff' },
  { name: "VEYL'S TEETH", ring: 3, data: 55, kind: 'asteroid', color: '#9aa5c0' },
  { name: 'SILENT HARBOR', ring: 3, data: 55, kind: 'station', color: '#8ad0c9' },
  { name: 'ORPHAN LIGHT', ring: 3, data: 55, kind: 'moon', color: '#f2e6b8' },
  { name: 'LAST CANDLE', ring: 3, data: 55, kind: 'planet', color: '#ffb03c' },
];

export const RING_RADIUS = { 1: 230, 2: 320, 3: 430 };
export const RING_PULL = { 1: 16, 2: 11, 3: 7 }; // px/s^2 a site's gravity pulls at its rim
export const TOTAL_DATA = SITE_DEFS.reduce((s, d) => s + d.data, 0); // 475

/** Stars for the backdrop: fixed points, drawn dim to bright. */
export function makeStars(random, count) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: random() * FIELD.width, y: random() * FIELD.height,
      r: 0.6 + random() * 1.5, a: 0.25 + random() * 0.65,
    });
  }
  return stars;
}

/** Place the 12 sites on their rings, angles spread with a seeded jitter. */
export function makeSites(random) {
  const byRing = { 1: [], 2: [], 3: [] };
  for (const def of SITE_DEFS) byRing[def.ring].push(def);
  const sites = [];
  for (const ring of [1, 2, 3]) {
    const defs = byRing[ring];
    const base = random() * Math.PI * 2;
    for (let i = 0; i < defs.length; i += 1) {
      const angle = base + (i / defs.length) * Math.PI * 2 + (random() - 0.5) * 0.5;
      const radius = RING_RADIUS[ring] + (random() - 0.5) * 24;
      sites.push({
        ...defs[i],
        x: MAW.x + Math.cos(angle) * radius,
        y: MAW.y + Math.sin(angle) * radius * 0.70,
        radius: defs[i].kind === 'planet' ? 26 : defs[i].kind === 'station' ? 22 : 16,
        pull: RING_PULL[ring],
        charted: 0, // 0 uncharted, 1 scanned (half), 2 landed (full)
        slingCooldown: 0,
      });
    }
  }
  return sites;
}

/** The solar wind: a direction and speed that shifts every WIND.changeEvery seconds. */
export function createWind(random) {
  let angle = random() * Math.PI * 2;
  let speed = WIND.minSpeed + random() * (WIND.maxSpeed - WIND.minSpeed);
  let timer = WIND.changeEvery;
  return {
    get angle() { return angle; },
    get speed() { return speed; },
    get x() { return Math.cos(angle); },
    get y() { return Math.sin(angle); },
    /** Compass name for the HUD: where the wind blows TO. */
    get name() {
      const deg = ((angle * 180) / Math.PI + 360) % 360;
      const names = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
      return names[Math.round(deg / 45) % 8];
    },
    step(dt, onShift) {
      timer -= dt;
      if (timer <= 0) {
        timer += WIND.changeEvery;
        angle = random() * Math.PI * 2;
        speed = WIND.minSpeed + random() * (WIND.maxSpeed - WIND.minSpeed);
        if (onShift) onShift();
      }
    },
  };
}

/** Seconds left on the mission clock. */
export function timeLeft(elapsed) {
  return Math.max(0, COUNTDOWN - elapsed);
}
