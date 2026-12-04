// The screenshot scenes behind ?shot=cover|chart|sling|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by an
// autopilot (aim for the nearest uncharted site, brake into its gravity ring,
// LAND when close, SCAN when fuel is short, burn away from a locking SCRAPJACK,
// never dive into the Maw's burn ring), so the frame is what a real game looks
// like and the same seed always gives the same frame.
import { MAW, STEP, TRADE } from '../atlas/config.js';
import { CHOICE_LAND, CHOICE_SCAN } from '../atlas/route-tradeoff.js';
import { SCREEN_OVER, SCREEN_PLAY } from '../atlas/render.js';

/** Steer toward `target` at a speed that fits the distance left to cover. */
function steerToward(ship, tx, ty, maxSpeed) {
  const dx = tx - ship.x, dy = ty - ship.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return null;
  const want = Math.min(maxSpeed, 40 + dist * 0.9);
  const vx = (dx / dist) * want - ship.vx;
  const vy = (dy / dist) * want - ship.vy;
  const err = Math.hypot(vx, vy);
  if (err < 24) return null;
  return { x: vx / err, y: vy / err };
}

/** The autopilot's one decision per step: thrust vector, brake, trade-off choice. */
export function autopilot(world) {
  const state = world.state;
  const ship = state.ship;
  const trade = state.trade;

  // A channel is running: station-keep on the site — unless a SCRAPJACK has a
  // lock on, in which case burn away and lose the channel. The Maw's pull drags
  // the ship toward the burn ring for the whole channel, so hold position with
  // a spring (desired velocity toward the site, scaled by the gap).
  if (trade.channel !== 0 && trade.active) {
    const locking = state.lockingDrone;
    if (locking && locking.lock > 1.0) {
      const dx = ship.x - locking.x, dy = ship.y - locking.y;
      const d = Math.hypot(dx, dy) || 1;
      return { thrust: { x: dx / d, y: dy / d }, brake: false, choice: 0 };
    }
    const site = trade.active;
    const dx = site.x - ship.x, dy = site.y - ship.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = Math.min(90, d * 2.2);
    const ex = (dx / d) * want - ship.vx;
    const ey = (dy / d) * want - ship.vy;
    const err = Math.hypot(ex, ey);
    return { thrust: err > 20 ? { x: ex / err, y: ey / err } : null, brake: false, choice: 0 };
  }

  // A locking drone: burn away from it, now.
  const locking = state.lockingDrone;
  if (locking && locking.lock > 0.5) {
    const dx = ship.x - locking.x, dy = ship.y - locking.y;
    const d = Math.hypot(dx, dy) || 1;
    return { thrust: { x: dx / d, y: dy / d }, brake: false, choice: 0 };
  }

  // A site in range: take the trade-off. SCAN first (it earns the landing),
  // then LAND when close and fuel allows, otherwise close in.
  const site = trade.active;
  if (site) {
    const d = Math.hypot(ship.x - site.x, ship.y - site.y);
    if (site.charted === 0) {
      return { thrust: null, brake: ship.speed > 30, choice: CHOICE_SCAN };
    }
    if (d <= TRADE.dockRadius + 8 && ship.fuel >= TRADE.landFuel + 4) {
      return { thrust: null, brake: ship.speed > 30, choice: CHOICE_LAND };
    }
    return { thrust: steerToward(ship, site.x, site.y, 90), brake: false, choice: 0 };
  }

  // No site in range: fly to the nearest uncharted one, around the Maw.
  let target = null;
  let bestD = Infinity;
  for (const s of state.sites) {
    if (s.charted === 2) continue;
    const d = Math.hypot(ship.x - s.x, ship.y - s.y);
    if (d < bestD) { bestD = d; target = s; }
  }
  if (!target) return { thrust: null, brake: true, choice: 0 };

  // The Maw's burn ring: if inside it, fly radially OUT — tangential thrust
  // only orbits the danger. Escape first, route second.
  const dm0 = Math.hypot(MAW.x - ship.x, MAW.y - ship.y);
  if (dm0 < MAW.dangerRadius + 40) {
    return { thrust: { x: (ship.x - MAW.x) / dm0, y: (ship.y - MAW.y) / dm0 }, brake: false, choice: 0 };
  }

  // Never dive into the burn ring: if the straight line to the target clips
  // it, detour via a waypoint on a safe circle around the Maw.
  const mx = MAW.x - ship.x, my = MAW.y - ship.y;
  const tx = target.x - ship.x, ty = target.y - ship.y;
  const segLen = Math.hypot(tx, ty) || 1;
  const cross = Math.abs(mx * ty - my * tx) / segLen;
  const along = (mx * tx + my * ty) / segLen;
  if (cross < MAW.dangerRadius + 70 && along > 0 && along < segLen) {
    const aShip = Math.atan2(ship.y - MAW.y, ship.x - MAW.x);
    const aTarget = Math.atan2(target.y - MAW.y, target.x - MAW.x);
    let diff = aTarget - aShip;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const aWay = aShip + Math.sign(diff || 1) * 0.9;
    const wx = MAW.x + Math.cos(aWay) * (MAW.dangerRadius + 110);
    const wy = MAW.y + Math.sin(aWay) * (MAW.dangerRadius + 110);
    return { thrust: steerToward(ship, wx, wy, 220), brake: false, choice: 0 };
  }
  return { thrust: steerToward(ship, target.x, target.y, 240), brake: false, choice: 0 };
}

/** Play the world forward with the autopilot until `stop` says so. */
function playUntil(world, stop, maxSeconds) {
  const limit = maxSeconds / STEP;
  for (let i = 0; i < limit; i += 1) {
    const a = autopilot(world);
    world.step(STEP, a.thrust, a.brake, a.choice);
    if (stop(world)) break;
  }
}

/**
 * Set `world` to the named scene (cover, chart, sling or end; any other name is
 * cover) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'chart') {
    // A planning moment: the first site in range, panel open, route half-read.
    playUntil(world, (w) => w.state.trade.active !== null && w.state.elapsed > 15, 90);
    return { screen: SCREEN_PLAY, best: state.data };
  }
  if (name === 'sling') {
    // The slingshot itself: stop just after the gravity ring pays speed.
    let slung = false;
    playUntil(world, (w) => {
      if (w.state.lastSling && !slung) { slung = true; return false; }
      return slung && w.state.slingFlashes.length > 0;
    }, 150);
    return { screen: SCREEN_PLAY, best: state.data };
  }
  if (name === 'end') {
    // The mission's end, won or lost, with the ledger on screen.
    playUntil(world, (w) => w.state.over, 320);
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.data };
  }
  // Cover: the hot late moment — most sites charted, fuel nearly gone, the
  // supernova about to take the Reach.
  playUntil(world, (w) => (w.state.data >= 380 || w.state.elapsed >= 175) && w.state.sitesCharted >= 10, 320);
  return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.data };
}
