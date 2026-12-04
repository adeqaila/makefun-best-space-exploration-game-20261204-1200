// The ship: thrust is a burn you pay for, drift is free, and every gravity well in
// the Reach pulls at you. Pure simulation — no drawing, no browser.
import { FIELD, MAW, SHIP, SLING, WIND } from './config.js';

export function createShip() {
  return {
    x: FIELD.width / 2, y: FIELD.height - 52,
    vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: 100, hull: 100,
    thrusting: false, braking: false,
    speed: 0, burnCost: 0, // shown on the HUD: fuel per second right now
  };
}

/** How much a burn costs right now: the solar wind taxes headwind burns. */
export function burnCostPerSecond(ship, wind) {
  if (!ship.thrusting) return 0;
  const dot = Math.cos(ship.angle) * wind.x + Math.sin(ship.angle) * wind.y;
  const mult = dot > 0 ? WIND.tailwindCost : WIND.headwindCost;
  return SHIP.burnFuel * mult;
}

/**
 * One fixed step of ship motion. `thrust` is a unit vector (or null); `brake` slows
 * the ship. Gravity from the Maw and nearby sites, the solar wind's push, and drag
 * all apply. Returns events as bit flags (see world.js).
 */
export function stepShip(ship, dt, thrust, brake, wind, mawPull, sites) {
  ship.thrusting = thrust !== null;
  ship.braking = brake;
  if (thrust) {
    ship.angle = Math.atan2(thrust.y, thrust.x);
    ship.vx += thrust.x * SHIP.accel * dt;
    ship.vy += thrust.y * SHIP.accel * dt;
    ship.fuel = Math.max(0, ship.fuel - burnCostPerSecond(ship, wind) * dt);
  }
  if (brake) {
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > 0) {
      const cut = Math.min(sp, SHIP.brake * dt);
      ship.vx -= (ship.vx / sp) * cut;
      ship.vy -= (ship.vy / sp) * cut;
    }
  }
  // The Maw's pull, growing as the supernova nears; sites pull near their rings.
  const dxm = MAW.x - ship.x, dym = MAW.y - ship.y;
  const dm = Math.hypot(dxm, dym);
  if (dm > 1 && dm < MAW.pullRadius) {
    const pull = mawPull * (1 - dm / MAW.pullRadius * 0.55);
    ship.vx += (dxm / dm) * pull * dt;
    ship.vy += (dym / dm) * pull * dt;
  }
  for (const site of sites) {
    const dx = site.x - ship.x, dy = site.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d > 1 && d < SLING.ringRadius) {
      const pull = site.pull * (1 - d / SLING.ringRadius * 0.5);
      ship.vx += (dx / d) * pull * dt;
      ship.vy += (dy / d) * pull * dt;
    }
  }
  // The solar wind pushes the ship, gently, always.
  ship.vx += wind.x * WIND.push * dt;
  ship.vy += wind.y * WIND.push * dt;
  // Drag, then the speed cap.
  const keep = 1 - SHIP.drag * dt;
  ship.vx *= keep;
  ship.vy *= keep;
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > SHIP.maxSpeed) {
    ship.vx = (ship.vx / sp) * SHIP.maxSpeed;
    ship.vy = (ship.vy / sp) * SHIP.maxSpeed;
  }
  ship.speed = Math.hypot(ship.vx, ship.vy);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  // The Reach has an edge: bounce softly, it costs no fuel to learn the map's size.
  if (ship.x < 16) { ship.x = 16; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > FIELD.width - 16) { ship.x = FIELD.width - 16; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 16) { ship.y = 16; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > FIELD.height - 16) { ship.y = FIELD.height - 16; ship.vy = -Math.abs(ship.vy) * 0.5; }
  ship.burnCost = burnCostPerSecond(ship, wind);
  return ship;
}
