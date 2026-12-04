// THE MAW and its patrol: the threat the judge can read. The Maw's pull grows as
// the supernova countdown falls and doubles during a surge; SCRAPJACK drones orbit
// the middle ring, lock on when close, and ram unless the ship burns away. Every
// intent is exposed on the state so the renderer (and the judge) can read it.
import { FIELD, MAW, SCRAPJACK } from './config.js';

export function createMaw() {
  return {
    surgeTimer: MAW.surgeEvery, surgeLeft: 0, surgeCount: 0,
    get surging() { return this.surgeLeft > 0; },
  };
}

/** The Maw's pull right now (px/s^2), from the countdown and any surge. */
export function mawPullNow(maw, timeLeft, countdownTotal) {
  const urgency = 1 - timeLeft / countdownTotal;
  let pull = MAW.pullBase + MAW.pullGrowth * urgency;
  if (maw.surging) pull *= MAW.surgeMult;
  return pull;
}

/** Advance the surge clock. Returns true on the step a surge starts. */
export function stepMaw(maw, dt, onSurge) {
  if (maw.surgeLeft > 0) {
    maw.surgeLeft -= dt;
    return false;
  }
  maw.surgeTimer -= dt;
  if (maw.surgeTimer <= 0) {
    maw.surgeTimer += MAW.surgeEvery;
    maw.surgeLeft = MAW.surgeLength;
    maw.surgeCount += 1;
    if (onSurge) onSurge();
    return true;
  }
  return false;
}

/** Seconds until the next surge (for the HUD's warning line). */
export function nextSurgeIn(maw) {
  return maw.surging ? maw.surgeLeft : maw.surgeTimer;
}

export function createDrones(random) {
  const drones = [];
  for (let i = 0; i < SCRAPJACK.count; i += 1) {
    drones.push({
      name: `SCRAPJACK-${i + 1}`,
      angle: random() * Math.PI * 2 + i * Math.PI,
      lock: 0, // seconds of lock-on accumulated; 0 = not locking
      x: 0, y: 0,
    });
  }
  return drones;
}

/**
 * Move the drones on their orbit and work their locks. Returns events:
 * { locked, rammed } with the drone that acted, so the world can log and damage.
 */
export function stepDrones(drones, dt, ship) {
  let rammed = null;
  let locking = null;
  for (const drone of drones) {
    drone.angle += SCRAPJACK.speed * dt;
    drone.x = MAW.x + Math.cos(drone.angle) * SCRAPJACK.orbitRadius;
    drone.y = MAW.y + Math.sin(drone.angle) * SCRAPJACK.orbitRadius * 0.70;
    const d = Math.hypot(ship.x - drone.x, ship.y - drone.y);
    if (d < SCRAPJACK.lockRadius) {
      drone.lock += dt;
      locking = drone;
      if (drone.lock >= SCRAPJACK.lockSeconds) {
        drone.lock = 0;
        rammed = drone;
      }
    } else if (d > SCRAPJACK.breakRadius) {
      drone.lock = 0;
    }
    // A partial lock decays slowly when the ship slips out of the lock ring.
    if (d >= SCRAPJACK.lockRadius && d <= SCRAPJACK.breakRadius && drone.lock > 0) {
      drone.lock = Math.max(0, drone.lock - dt * 0.5);
    }
  }
  return { locking, rammed };
}

/** Where the drones are on the map (for the renderer). */
export function dronePositions(drones) {
  return drones.map((d) => ({ name: d.name, x: d.x, y: d.y, lock: d.lock }));
}

export { FIELD };
