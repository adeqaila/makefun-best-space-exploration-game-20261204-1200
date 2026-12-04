// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical area;
// the renderer scales it to the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };
export const STEP = 1 / 60;

/** The dying star at the map's heart. Everything orbits its pull. */
export const MAW = {
  x: 640, y: 360, radius: 64,
  dangerRadius: 120,      // inside this ring the hull burns
  pullRadius: 430,         // its gravity reaches this far
  pullBase: 26,            // px/s^2 at the rim, growing as the countdown falls
  pullGrowth: 46,          // extra pull when the supernova is imminent
  hullDrain: 7,            // hull per second inside the danger ring
  surgeEvery: 25,          // seconds between surges
  surgeLength: 4,          // seconds a surge lasts
  surgeMult: 2.2,          // pull multiplier during a surge
};

/** The mission clock: reach WIN_DATA before it hits zero. */
export const COUNTDOWN = 200; // seconds to supernova
export const WIN_DATA = 400;  // data needed to complete the chart
export const FUEL_START = 100;
export const HULL_START = 100;

/** The ship: thrust is a burn you pay for; drift is free. */
export const SHIP = {
  radius: 11,
  accel: 240,        // px/s^2 while burning
  maxSpeed: 200,     // px/s
  drag: 0.14,         // velocity kept per second is (1 - drag*dt)
  burnFuel: 0.8,      // fuel per second of burn
  brakeFuel: 0,       // braking (Space) is free, but slow
  brake: 260,         // px/s^2 of braking
};

/** Solar wind: a weather that changes what a burn costs. */
export const WIND = {
  changeEvery: 20,    // seconds between shifts
  minSpeed: 10, maxSpeed: 40, // m/s shown on the HUD
  push: 7,            // px/s^2 it pushes the ship
  tailwindCost: 0.7,  // burn cost multiplier burning with the wind
  headwindCost: 1.4,  // burn cost multiplier burning against it
};

/** Landing and scanning a site: the route trade-off, in numbers. A site must be
 * scanned before it can be landed on — the scan is what changes the next move. */
export const TRADE = {
  landFuel: 4, landSeconds: 9,   // dock: the rest of the data, costs fuel + time
  scanFuel: 2, scanSeconds: 4,   // scan from afar: half the data, cheap
  nearRadius: 118,                 // the trade-off panel opens inside this
  dockRadius: 46,                  // landing needs the ship this close
};

/** The patrol that hunts you on the middle ring. */
export const SCRAPJACK = {
  count: 2, orbitRadius: 300, speed: 0.11, // rad/s around the Maw
  lockRadius: 84, breakRadius: 124, lockSeconds: 4,
  ramDamage: 15, knockback: 190,
};

/** Slingshot: flying a site's gravity ring fast pays you speed. */
export const SLING = {
  ringRadius: 120, minSpeed: 120, boost: 1.3, cooldown: 3,
};

export const PALETTE = {
  backdrop: '#070a14', space: '#0b1024', nebula: '#1a1440', nebula2: '#241a3a',
  star: '#e8ecff', dimStar: '#8b93b8',
  maw: '#ff5a3c', mawCore: '#ffd23c', mawRing: '#7a1e12',
  ship: '#7fe7ff', shipTrail: '#2e7fa8',
  site: '#f2c94c', siteDone: '#59d68c', siteRing: '#3a4668',
  fuel: '#ffb03c', hull: '#59d68c', data: '#7fe7ff', danger: '#ff5a3c',
  panel: '#10182e', panelEdge: '#2a3a5e', text: '#eef1f5', muted: '#9aa5c0',
  wind: '#b48cff', log: '#c8d2ea',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best chart is kept between visits (this browser only). */
export const BEST_KEY = 'slingshot-atlas.best';
