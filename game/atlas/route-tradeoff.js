// The route trade-off: when the ship is near an uncharted site, three numbered
// choices open — LAND (full data, costs fuel and time), SCAN (half the data,
// cheap), SLINGSHOT (fly past for free speed). A choice channels for a fixed
// time; leaving the radius or taking a hit cancels it.
import { TRADE } from './config.js';

export const CHOICE_NONE = 0;
export const CHOICE_LAND = 1;
export const CHOICE_SCAN = 2;

export function nearestSiteInRange(ship, sites) {
  let best = null;
  let bestD = Infinity;
  for (const site of sites) {
    if (site.charted === 2) continue;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y);
    if (d < TRADE.nearRadius && d < bestD) {
      best = site;
      bestD = d;
    }
  }
  return best === null ? null : { site: best, distance: bestD };
}

export function createTradeoff() {
  return {
    active: null,      // the site the panel is open for
    site: null,        // the site a running channel is bound to (never changes mid-channel)
    channel: CHOICE_NONE,
    channelLeft: 0,
    channelTotal: 0,
    lastResult: null,  // { kind: 'land'|'scan'|'sling', site, data } for the log
  };
}

/**
 * Begin a channelled choice. LAND needs the ship close (dock radius); SCAN works
 * from the panel's range. Returns false when the choice cannot start.
 */
export function startChoice(trade, choice, ship, site) {
  if (trade.channel !== CHOICE_NONE) return false;
  if (choice === CHOICE_LAND) {
    const d = Math.hypot(ship.x - site.x, ship.y - site.y);
    if (site.charted < 1) return false; // scan it first — the scan is what earns the landing
    if (d > TRADE.dockRadius || ship.fuel < TRADE.landFuel) return false;
    trade.site = site;
    trade.channel = CHOICE_LAND;
    trade.channelTotal = TRADE.landSeconds;
    trade.channelLeft = TRADE.landSeconds;
    return true;
  }
  if (choice === CHOICE_SCAN) {
    if (ship.fuel < TRADE.scanFuel) return false;
    trade.site = site;
    trade.channel = CHOICE_SCAN;
    trade.channelTotal = TRADE.scanSeconds;
    trade.channelLeft = TRADE.scanSeconds;
    return true;
  }
  return false;
}

/**
 * Advance a channel, bound to the site it started on: the panel may swing to
 * another site while the ship drifts, but the channel's site never changes.
 * The ship must stay near that site (LAND: dock radius; SCAN: panel range) or
 * the channel cancels. When the channel reaches zero its cost and data are
 * applied and the result is returned; otherwise null.
 */
export function stepTradeoff(trade, dt, ship) {
  if (trade.channel === CHOICE_NONE || !trade.site) return null;
  const site = trade.site;
  const d = Math.hypot(ship.x - site.x, ship.y - site.y);
  const limit = trade.channel === CHOICE_LAND ? TRADE.dockRadius + 26 : TRADE.nearRadius;
  if (d > limit) {
    trade.channel = CHOICE_NONE;
    trade.channelLeft = 0;
    trade.site = null;
    trade.lastResult = { kind: 'cancelled', site };
    return trade.lastResult;
  }
  trade.channelLeft -= dt;
  if (trade.channelLeft > 0) return null;
  return finishChannel(trade, ship, site);
}

/** Finish a channel that reached zero: apply its cost and data, return the result. */
export function finishChannel(trade, ship, site) {
  if (trade.channel === CHOICE_LAND) {
    ship.fuel = Math.max(0, ship.fuel - TRADE.landFuel);
    ship.vx = 0;
    ship.vy = 0;
    // The landing banks the rest of the site's data (the scan banked the first half).
    const gained = site.charted === 1 ? site.data - Math.ceil(site.data / 2) : site.data;
    site.charted = 2;
    trade.lastResult = { kind: 'land', site, data: gained };
  } else if (trade.channel === CHOICE_SCAN) {
    ship.fuel = Math.max(0, ship.fuel - TRADE.scanFuel);
    const gained = site.charted === 0 ? Math.ceil(site.data / 2) : 0;
    if (site.charted === 0) site.charted = 1;
    trade.lastResult = { kind: 'scan', site, data: gained };
  } else {
    return null;
  }
  trade.channel = CHOICE_NONE;
  trade.channelLeft = 0;
  trade.site = null;
  return trade.lastResult;
}

/** The three options, with their costs, for the panel and the HUD strip. */
export function tradeoffOptions(site, ship) {
  const d = Math.hypot(ship.x - site.x, ship.y - site.y);
  const remaining = site.charted === 1 ? site.data - Math.ceil(site.data / 2) : site.data;
  const half = Math.ceil(site.data / 2);
  return [
    {
      key: '1', name: 'LAND', cost: `−${TRADE.landFuel} FUEL · ${TRADE.landSeconds}s`,
      gain: site.charted === 1 ? `+${remaining} DATA (THE REST)` : `+${site.data} DATA (FULL)`,
      ok: site.charted === 1 && d <= TRADE.dockRadius && ship.fuel >= TRADE.landFuel,
      why: site.charted === 0 ? 'SCAN IT FIRST — THE SCAN EARNS THE LANDING' : d > TRADE.dockRadius ? `TOO FAR — CLOSE TO ${TRADE.dockRadius} m` : 'DOCK AND CHART THE REST',
    },
    {
      key: '2', name: 'SCAN', cost: `−${TRADE.scanFuel} FUEL · ${TRADE.scanSeconds}s`,
      gain: site.charted === 0 ? `+${half} DATA (HALF)` : '+0 DATA',
      ok: site.charted === 0 && ship.fuel >= TRADE.scanFuel,
      why: site.charted === 0 ? 'FROM AFAR — KEEP YOUR SPEED' : 'ALREADY SCANNED — LAND IT',
    },
    {
      key: '3', name: 'SLINGSHOT', cost: 'FREE · KEEP FLYING',
      gain: '+SPEED OFF ITS GRAVITY', ok: true,
      why: 'NO DATA — BUT THE PULL PAYS YOUR FUEL',
    },
  ];
}
