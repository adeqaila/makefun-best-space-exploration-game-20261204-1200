// The game's rules and state, with no drawing and no browser in it: the ship, the
// Maw, the patrol, the wind, the 12 sites and the mission clock. step() advances
// one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens. Nothing here allocates after
// createWorld returns, and the same seed always plays the same game.
import { COUNTDOWN, FIELD, FUEL_START, HULL_START, MAW, SCRAPJACK, SHIP, SLING, WIN_DATA } from './config.js';
import { createRandom } from './random.js';
import { createWind, makeSites, makeStars, timeLeft, TOTAL_DATA } from './star-map.js';
import { createShip, stepShip } from './ship-thrust-and-drift.js';
import { createDrones, createMaw, mawPullNow, nextSurgeIn, stepDrones, stepMaw } from './maw-that-pulls.js';
import { CHOICE_LAND, CHOICE_NONE, CHOICE_SCAN, createTradeoff, nearestSiteInRange, startChoice, stepTradeoff, tradeoffOptions } from './route-tradeoff.js';
import { createLog, rankFor } from './discovery-log.js';

export const EVENT_SCAN = 1;
export const EVENT_LAND = 2;
export const EVENT_SLING = 4;
export const EVENT_HIT = 8;      // hull damage (Maw burn or a ram)
export const EVENT_RAM = 16;
export const EVENT_SURGE = 32;
export const EVENT_WIND = 64;
export const EVENT_WIN = 128;
export const EVENT_LOSE = 256;

export const LOSE_FUEL = 'ADRIFT — OUT OF FUEL';
export const LOSE_HULL = 'HULL BREACH — THE REACH KEEPS THE SHIP';
export const LOSE_TIME = 'SUPERNOVA — THE MAW TOOK THE REACH';

export function createWorld(random) {
  const stars = makeStars(random, 170);
  const sites = makeSites(random);
  const wind = createWind(random);
  const maw = createMaw();
  const drones = createDrones(random);
  const ship = createShip();
  const trade = createTradeoff();
  const log = createLog(6);
  const state = {
    ship, sites, stars, wind, maw, drones, trade, log,
    elapsed: 0, data: 0, sitesCharted: 0,
    over: false, won: false, loseReason: '',
    slingFlashes: [], // {x, y, text, left} — slingshot popups, drawn then forgotten
    lastSling: '',
  };

  function reset() {
    state.elapsed = 0;
    state.data = 0;
    state.sitesCharted = 0;
    state.over = false;
    state.won = false;
    state.loseReason = '';
    state.slingFlashes.length = 0;
    state.lastSling = '';
    ship.x = FIELD.width / 2;
    ship.y = FIELD.height - 52;
    ship.vx = 0; ship.vy = 0; ship.angle = -Math.PI / 2;
    ship.fuel = FUEL_START; ship.hull = HULL_START;
    for (const site of sites) { site.charted = 0; site.slingCooldown = 0; }
    for (const drone of drones) drone.lock = 0;
    maw.surgeTimer = MAW.surgeEvery; maw.surgeLeft = 0; maw.surgeCount = 0;
    trade.active = null; trade.site = null; trade.channel = CHOICE_NONE; trade.channelLeft = 0; trade.lastResult = null;
    log.lines.length = 0;
    log.add(0, 'KESTREL-9 LAUNCHED — CHART 12 SITES BEFORE THE SUPERNOVA');
  }

  /** The trade-off panel's site right now (null when nothing is in range). */
  function panelSite() {
    const near = nearestSiteInRange(ship, sites);
    return near === null ? null : near.site;
  }

  /**
   * One fixed step. `thrust` is a unit vector or null, `brake` a boolean, `choice`
   * is 0/1/2 for the trade-off keys. Returns event flags.
   */
  function step(dt, thrust, brake, choice) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    const left = timeLeft(state.elapsed);

    // The wind shifts on its own clock; the log tells the player what changed.
    wind.step(dt, () => {
      log.add(state.elapsed, `SOLAR WIND SHIFTED → ${wind.name} ${Math.round(wind.speed)} m/s — BURN COSTS CHANGED`);
      events |= EVENT_WIND;
    });

    // The Maw surges on its own clock; its pull grows as the countdown falls.
    if (stepMaw(maw, dt, () => {
      log.add(state.elapsed, 'THE MAW SURGES — PULL ×2.2 FOR 4 s — HOLD YOUR LINE');
      events |= EVENT_SURGE;
    })) events |= EVENT_SURGE;
    const pull = mawPullNow(maw, left, COUNTDOWN);

    // The ship flies: thrust, gravity, wind, drag.
    stepShip(ship, dt, thrust, brake, wind, pull, sites);

    // Slingshot: a fast pass through a site's gravity ring pays speed — free.
    for (const site of sites) {
      if (site.slingCooldown > 0) site.slingCooldown -= dt;
      const d = Math.hypot(ship.x - site.x, ship.y - site.y);
      if (site.slingCooldown <= 0 && d < SLING.ringRadius && ship.speed > SLING.minSpeed) {
        const boost = Math.round(ship.speed * (SLING.boost - 1));
        ship.vx *= SLING.boost;
        ship.vy *= SLING.boost;
        const capped = Math.min(Math.hypot(ship.vx, ship.vy), SHIP.maxSpeed);
        const sp = Math.hypot(ship.vx, ship.vy);
        ship.vx = (ship.vx / sp) * capped;
        ship.vy = (ship.vy / sp) * capped;
        site.slingCooldown = SLING.cooldown;
        state.lastSling = `SLINGSHOT +${boost} m/s OFF ${site.name}`;
        log.add(state.elapsed, state.lastSling);
        state.slingFlashes.push({ x: ship.x, y: ship.y - 24, text: `+${boost} m/s`, left: 1.2 });
        events |= EVENT_SLING;
      }
    }
    for (let i = state.slingFlashes.length - 1; i >= 0; i -= 1) {
      state.slingFlashes[i].left -= dt;
      if (state.slingFlashes[i].left <= 0) state.slingFlashes.splice(i, 1);
    }

    // The Maw's danger ring burns the hull.
    const dm = Math.hypot(MAW.x - ship.x, MAW.y - ship.y);
    if (dm < MAW.dangerRadius) {
      ship.hull = Math.max(0, ship.hull - MAW.hullDrain * dt);
      events |= EVENT_HIT;
    }

    // The patrol locks on and rams.
    const { locking, rammed } = stepDrones(drones, dt, ship);
    if (rammed) {
      ship.hull = Math.max(0, ship.hull - SCRAPJACK.ramDamage);
      const d = Math.hypot(ship.x - rammed.x, ship.y - rammed.y) || 1;
      ship.vx += ((ship.x - rammed.x) / d) * SCRAPJACK.knockback;
      ship.vy += ((ship.y - rammed.y) / d) * SCRAPJACK.knockback;
      log.add(state.elapsed, `${rammed.name} RAMMED THE HULL −${SCRAPJACK.ramDamage} — BURN CLEAR`);
      events |= EVENT_RAM | EVENT_HIT;
    }
    state.lockingDrone = locking;

    // The trade-off: open the panel near a site, run a channel, bank the data.
    const site = panelSite();
    trade.active = site;
    if (choice === CHOICE_LAND || choice === CHOICE_SCAN) {
      if (site && trade.channel === CHOICE_NONE) startChoice(trade, choice, ship, site);
    }
    if (trade.channel !== CHOICE_NONE) {
      const result = stepTradeoff(trade, dt, ship);
      if (result && (result.kind === 'land' || result.kind === 'scan')) {
        state.data += result.data;
        state.sitesCharted = sites.filter((s) => s.charted > 0).length;
        const verb = result.kind === 'land' ? 'LANDED ON' : 'SCANNED';
        log.add(state.elapsed, `${verb} ${result.site.name} +${result.data} DATA`);
        events |= result.kind === 'land' ? EVENT_LAND : EVENT_SCAN;
      } else if (result && result.kind === 'cancelled') {
        log.add(state.elapsed, `CHANNEL LOST AT ${result.site.name} — TOO FAR OUT`);
      }
    }

    // Win, lose, and the end of the line.
    if (state.data >= WIN_DATA) {
      state.over = true;
      state.won = true;
      events |= EVENT_WIN;
    } else if (ship.hull <= 0) {
      state.over = true;
      state.loseReason = LOSE_HULL;
      events |= EVENT_LOSE;
    } else if (ship.fuel <= 0 && ship.speed < 8) {
      state.over = true;
      state.loseReason = LOSE_FUEL;
      events |= EVENT_LOSE;
    } else if (left <= 0) {
      state.over = true;
      state.loseReason = LOSE_TIME;
      events |= EVENT_LOSE;
    }
    return events;
  }

  /** The end-of-mission ledger for the over screen. */
  function ledger() {
    return {
      data: state.data, sites: state.sitesCharted, fuel: Math.round(ship.fuel),
      hull: Math.round(ship.hull), elapsed: state.elapsed,
      rank: rankFor(state.data, ship.fuel, state.won),
      won: state.won, reason: state.loseReason,
    };
  }

  reset();
  return {
    state, reset, step, ledger, panelSite,
    optionsFor(site) { return tradeoffOptions(site, ship); },
    windName() { return wind.name; },
    windSpeed() { return Math.round(wind.speed); },
    timeLeft() { return timeLeft(state.elapsed); },
    mawPull() { return mawPullNow(maw, timeLeft(state.elapsed), COUNTDOWN); },
    surgeIn() { return nextSurgeIn(maw); },
    totalData: TOTAL_DATA,
  };
}

export { createRandom };
