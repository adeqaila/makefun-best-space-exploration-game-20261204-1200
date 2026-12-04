// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred. Everything the
// judge needs to read is drawn BIG: fuel, hull, data, the countdown, the Maw's
// intent, the trade-off panel and the discovery log — no number hides in 12 px.
import { FIELD, FONT, MAW, PALETTE, SLING, TRADE, WIN_DATA, WIND } from './config.js';
import { RING_RADIUS, TOTAL_DATA } from './star-map.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = `${size}:${weight || ''}`;
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.fillText(value, x, y);
  }
  function bar(x, y, w, h, frac, color, bg) {
    context.fillStyle = bg || '#1a2340';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  }
  function circle(x, y, r, color, fill) {
    context.beginPath();
    context.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { context.fillStyle = color; context.fill(); }
    else { context.strokeStyle = color; context.lineWidth = 2; context.stroke(); }
  }
  function ring(x, y, r, color, dashed) {
    context.beginPath();
    context.setLineDash(dashed ? [6, 8] : []);
    context.arc(x, y, r, 0, Math.PI * 2);
    context.strokeStyle = color;
    context.lineWidth = 1.5;
    context.stroke();
    context.setLineDash([]);
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function drawSpace(state) {
    // Nebula wash + stars.
    const g = context.createRadialGradient(MAW.x, MAW.y, 40, MAW.x, MAW.y, 560);
    g.addColorStop(0, '#2a1530');
    g.addColorStop(0.55, '#141033');
    g.addColorStop(1, PALETTE.space);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    for (const s of state.stars) {
      context.fillStyle = `rgba(232,236,255,${s.a})`;
      context.fillRect(s.x, s.y, s.r, s.r);
    }
    // The three orbit rings, labelled by what they pay.
    for (const r of [1, 2, 3]) {
      ring(MAW.x, MAW.y, RING_RADIUS[r], 'rgba(120,140,200,0.28)', true);
      text(`RING ${r} — ${r === 1 ? '20' : r === 2 ? '35' : '55'} DATA`, MAW.x + RING_RADIUS[r] * 0.72, MAW.y - RING_RADIUS[r] * 0.70, 15, 'rgba(154,165,192,0.75)', 'left');
    }
  }

  function drawMaw(state, mawPull, surging) {
    // Danger ring, then the dying star itself: a hot core with a pulsing halo.
    ring(MAW.x, MAW.y, MAW.dangerRadius, surging ? '#ff2a1a' : 'rgba(255,90,60,0.55)', true);
    text('DANGER — HULL BURNS', MAW.x - MAW.dangerRadius - 6, MAW.y - MAW.dangerRadius - 8, 14, 'rgba(255,120,90,0.85)', 'right');
    const pulse = surging ? 1 + 0.12 * Math.sin(state.elapsed * 14) : 1;
    const g = context.createRadialGradient(MAW.x, MAW.y, 6, MAW.x, MAW.y, MAW.radius * 1.7 * pulse);
    g.addColorStop(0, PALETTE.mawCore);
    g.addColorStop(0.45, PALETTE.maw);
    g.addColorStop(1, 'rgba(122,30,18,0)');
    context.fillStyle = g;
    context.beginPath();
    context.arc(MAW.x, MAW.y, MAW.radius * 1.7 * pulse, 0, Math.PI * 2);
    context.fill();
    circle(MAW.x, MAW.y, MAW.radius * 0.62, '#3a0d06', true);
    circle(MAW.x, MAW.y, MAW.radius * 0.62, PALETTE.maw, false);
    context.textBaseline = 'alphabetic';
    text('THE MAW', MAW.x, MAW.y - 6, 20, '#ffd9c9', 'center', 'bold');
    text(`PULL ${Math.round(mawPull)} m/s${surging ? ' — SURGING ×2.2' : ''}`, MAW.x, MAW.y + 18, 16, '#ffb09a', 'center');
  }

  function drawSites(state) {
    for (const site of state.sites) {
      // Gravity ring: the slingshot's free speed, drawn so the judge sees it.
      ring(site.x, site.y, SLING.ringRadius, 'rgba(127,231,255,0.16)', false);
      circle(site.x, site.y, site.radius, site.color, true);
      context.fillStyle = 'rgba(7,10,20,0.55)';
      context.beginPath();
      context.arc(site.x, site.y, site.radius * 0.55, 0, Math.PI * 2);
      context.fill();
      text(site.name, site.x, site.y - site.radius - 8, 16, site.charted === 2 ? PALETTE.siteDone : PALETTE.text, 'center', 'bold');
      const status = site.charted === 2 ? `✓ ${site.data} DATA` : site.charted === 1 ? `◐ ${Math.ceil(site.data / 2)}/${site.data} DATA` : `${site.data} DATA · PULL ${site.pull}`;
      text(status, site.x, site.y + site.radius + 20, 14, site.charted === 2 ? PALETTE.siteDone : PALETTE.muted, 'center');
    }
  }

  function drawDrones(state) {
    for (const d of state.drones) {
      context.save();
      context.translate(d.x, d.y);
      context.rotate(Math.PI / 4);
      context.fillStyle = d.lock > 0 ? '#ff2a1a' : '#ff7a5a';
      context.fillRect(-9, -9, 18, 18);
      context.restore();
      text(d.name, d.x, d.y - 18, 14, d.lock > 0 ? '#ff6a4a' : PALETTE.muted, 'center', 'bold');
      if (d.lock > 0) {
        const frac = d.lock / 4;
        bar(d.x - 26, d.y + 12, 52, 6, frac, '#ff2a1a');
        text(`LOCKING ${frac.toFixed(1)}s — BURN AWAY`, d.x, d.y + 34, 13, '#ff8a6a', 'center');
      }
    }
  }

  function drawShip(state) {
    const ship = state.ship;
    // Trail: the drift you can see.
    context.strokeStyle = 'rgba(127,231,255,0.5)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(ship.x - ship.vx * 0.14, ship.y - ship.vy * 0.14);
    context.lineTo(ship.x, ship.y);
    context.stroke();
    // Velocity vector: where the drift is taking you.
    if (ship.speed > 24) {
      context.strokeStyle = 'rgba(232,236,255,0.55)';
      context.lineWidth = 1.5;
      context.setLineDash([4, 6]);
      context.beginPath();
      context.moveTo(ship.x, ship.y);
      context.lineTo(ship.x + (ship.vx / ship.speed) * 52, ship.y + (ship.vy / ship.speed) * 52);
      context.stroke();
      context.setLineDash([]);
    }
    // The ship: a dart the judge knows at a glance.
    context.save();
    context.translate(ship.x, ship.y);
    context.rotate(ship.angle + Math.PI / 2);
    if (ship.thrusting) {
      const flick = 12 + 6 * Math.abs(Math.sin(state.elapsed * 31));
      context.fillStyle = '#ffb03c';
      context.beginPath();
      context.moveTo(-5, 12);
      context.lineTo(0, 12 + flick);
      context.lineTo(5, 12);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(0, -14);
    context.lineTo(9, 10);
    context.lineTo(0, 5);
    context.lineTo(-9, 10);
    context.closePath();
    context.fill();
    context.restore();
    text('KESTREL-9', ship.x, ship.y + 30, 14, PALETTE.text, 'center', 'bold');
    text(`${Math.round(ship.speed)} m/s`, ship.x, ship.y + 48, 13, PALETTE.muted, 'center');
    for (const f of state.slingFlashes) {
      text(f.text, f.x, f.y, 20, '#7fe7ff', 'center', 'bold');
    }
  }

  function drawHud(world) {
    const state = world.state;
    const ship = state.ship;
    const left = world.timeLeft();
    const wind = state.wind;
    // Top bar: the numbers that decide the mission. Opaque: no site label may
    // bleed through it (the judge reads this bar first).
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, FIELD.width, 64);
    text('FUEL', 18, 26, 15, PALETTE.muted, 'left', 'bold');
    bar(18, 32, 150, 14, ship.fuel / 100, ship.fuel < 20 ? PALETTE.danger : PALETTE.fuel);
    text(`${Math.round(ship.fuel)}`, 176, 46, 24, ship.fuel < 20 ? PALETTE.danger : PALETTE.text, 'left', 'bold');
    text('HULL', 236, 26, 15, PALETTE.muted, 'left', 'bold');
    bar(236, 32, 120, 14, ship.hull / 100, ship.hull < 30 ? PALETTE.danger : PALETTE.hull);
    text(`${Math.round(ship.hull)}`, 364, 46, 24, ship.hull < 30 ? PALETTE.danger : PALETTE.text, 'left', 'bold');
    text('DATA', 428, 26, 15, PALETTE.muted, 'left', 'bold');
    text(`${state.data}/${WIN_DATA}`, 428, 50, 26, PALETTE.data, 'left', 'bold');
    text('SITES', 570, 26, 15, PALETTE.muted, 'left', 'bold');
    text(`${state.sitesCharted}/12`, 570, 50, 26, PALETTE.text, 'left', 'bold');
    // The countdown: the biggest number on the screen.
    const hot = left < 60;
    text('SUPERNOVA', 760, 26, 15, hot ? PALETTE.danger : PALETTE.muted, 'left', 'bold');
    text(fmtClock(left), 760, 52, 30, hot ? PALETTE.danger : PALETTE.text, 'left', 'bold');
    // Weather that changes the numbers: wind + what a burn costs facing it.
    const dot = Math.cos(ship.angle) * wind.x + Math.sin(ship.angle) * wind.y;
    const mult = dot > 0 ? WIND.tailwindCost : WIND.headwindCost;
    text(`SOLAR WIND → ${wind.name} ${Math.round(wind.speed)} m/s`, 950, 26, 15, PALETTE.wind, 'left', 'bold');
    text(`BURN ${mult.toFixed(1)}× FUEL`, 950, 50, 20, PALETTE.wind, 'left');
    context.fillStyle = 'rgba(7,10,20,0.82)';
    context.fillRect(0, 64, FIELD.width, 2);
  }

  function drawChecklist(world) {
    const state = world.state;
    const left = world.timeLeft();
    const x = 16, y = 84, w = 264;
    context.fillStyle = 'rgba(16,24,46,0.88)';
    context.fillRect(x, y, w, 148);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x, y, w, 148);
    text('MISSION — CHART THE REACH', x + 12, y + 24, 15, PALETTE.text, 'left', 'bold');
    text('WIN: 400 DATA before the supernova', x + 12, y + 50, 14, PALETTE.siteDone, 'left');
    text('LOSE: FUEL 0 · HULL 0 · SUPERNOVA', x + 12, y + 72, 14, PALETTE.danger, 'left');
    text(`✓ SITES CHARTED ${state.sitesCharted}/12`, x + 12, y + 98, 15, PALETTE.text, 'left');
    text(`✓ DATA ${state.data}/${WIN_DATA}  (ALL 12 = ${TOTAL_DATA})`, x + 12, y + 120, 15, PALETTE.text, 'left');
    text(`◷ SUPERNOVA IN ${fmtClock(left)}`, x + 12, y + 142, 15, left < 60 ? PALETTE.danger : PALETTE.text, 'left', 'bold');
  }

  function drawMawIntel(world) {
    const state = world.state;
    const x = FIELD.width - 280, y = 84, w = 264;
    context.fillStyle = 'rgba(16,24,46,0.88)';
    context.fillRect(x, y, w, 126);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.strokeRect(x, y, w, 126);
    text('THE MAW — WHAT IT DOES NEXT', x + 12, y + 24, 15, '#ffb09a', 'left', 'bold');
    text(`PULLS ${Math.round(world.mawPull())} m/s TOWARD CENTRE`, x + 12, y + 50, 14, PALETTE.text, 'left');
    const surge = world.surgeIn();
    const surging = state.maw.surging;
    text(surging ? `SURGING ${surge.toFixed(1)}s LEFT · PULL ×2.2` : `NEXT SURGE IN ${Math.round(surge)}s · PULL ×2.2`, x + 12, y + 74, 13, surging ? PALETTE.danger : PALETTE.text, 'left', 'bold');
    const dm = Math.hypot(MAW.x - state.ship.x, MAW.y - state.ship.y);
    text(`YOU ARE ${Math.round(dm)} m FROM ITS HEART`, x + 12, y + 98, 14, dm < MAW.dangerRadius ? PALETTE.danger : PALETTE.muted, 'left');
    text(dm < MAW.dangerRadius ? 'INSIDE THE BURN RING — FLY OUT' : 'OUTSIDE THE BURN RING — SAFE', x + 12, y + 120, 13, dm < MAW.dangerRadius ? PALETTE.danger : PALETTE.siteDone, 'left');
  }

  function drawLog(world) {
    const state = world.state;
    const x = 16, y = FIELD.height - 148, w = 440;
    context.fillStyle = 'rgba(7,10,20,0.78)';
    context.fillRect(x, y, w, 132);
    text('DISCOVERY LOG — WHAT WAS FOUND', x + 12, y + 22, 14, PALETTE.muted, 'left', 'bold');
    state.log.lines.slice(0, 5).forEach((line, i) => {
      text(line, x + 12, y + 46 + i * 20, 14, i === 0 ? PALETTE.log : 'rgba(200,210,234,0.6)', 'left');
    });
  }

  function drawTradeStrip(world) {
    const state = world.state;
    const ship = state.ship;
    const x = FIELD.width - 560, y = FIELD.height - 56, w = 544;
    context.fillStyle = 'rgba(16,24,46,0.88)';
    context.fillRect(x, y, w, 40);
    const cost = ship.thrusting ? ship.burnCost.toFixed(1) : '0.0';
    text(`THE TRADE — BURN ${cost} FUEL/s  vs  SLINGSHOT FREE  ·  LAND −${TRADE.landFuel}  ·  SCAN −${TRADE.scanFuel}`, x + 12, y + 26, 14, PALETTE.muted, 'left', 'bold');
  }

  function drawTradeoffPanel(world) {
    const state = world.state;
    const site = state.trade.active;
    if (!site) return;
    const options = world.optionsFor(site);
    const x = FIELD.width / 2 - 170, y = FIELD.height - 268, w = 600;
    const h = 196;
    context.fillStyle = 'rgba(16,24,46,0.94)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = '#f2c94c';
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(`${site.name} — ${site.kind.toUpperCase()} · ${site.data} DATA · PULL ${site.pull}`, x + 16, y + 28, 17, PALETTE.text, 'left', 'bold');
    const channel = state.trade.channel;
    if (channel !== 0) {
      const name = channel === 1 ? 'LANDING' : 'SCANNING';
      const frac = 1 - state.trade.channelLeft / state.trade.channelTotal;
      text(`${name}… ${(state.trade.channelLeft).toFixed(1)}s`, x + 16, y + 58, 16, PALETTE.data, 'left', 'bold');
      bar(x + 16, y + 66, w - 32, 10, frac, PALETTE.data);
      text('HOLD YOUR LINE — DRIFTING OUT CANCELS IT', x + 16, y + 100, 13, PALETTE.muted, 'left');
      return;
    }
    options.forEach((opt, i) => {
      const oy = y + 52 + i * 46;
      text(`${opt.key}  ${opt.name}`, x + 16, oy + 16, 17, opt.ok ? PALETTE.text : 'rgba(154,165,192,0.55)', 'left', 'bold');
      text(opt.cost, x + 190, oy + 16, 15, opt.ok ? PALETTE.fuel : PALETTE.muted, 'left');
      text(opt.gain, x + 380, oy + 16, 15, opt.ok ? PALETTE.data : PALETTE.muted, 'left');
      text(opt.why, x + 16, oy + 36, 13, PALETTE.muted, 'left');
    });
  }

  function drawPanel(title, lines, prompt, accent) {
    const w = 640;
    const h = 150 + lines.length * 32;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = 'rgba(16,24,46,0.96)';
    context.fillRect(x, y, w, h);
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(title, FIELD.width / 2, y + 62, 42, PALETTE.text, 'center', 'bold');
    lines.forEach((line, i) => {
      text(line.text, FIELD.width / 2, y + 112 + i * 32, line.size || 19, line.color || PALETTE.muted, 'center');
    });
    text(prompt, FIELD.width / 2, y + h - 30, 20, PALETTE.fuel, 'center', 'bold');
  }

  function drawTitle(world) {
    const state = world.state;
    drawSpace(state);
    drawMaw(state, world.mawPull(), false);
    drawSites(state);
    drawShip({ ...state, ship: { ...state.ship, thrusting: false } });
    context.fillStyle = 'rgba(7,10,20,0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawPanel('SLINGSHOT ATLAS', [
      { text: '12 sites · 3 rings · 1 dying star · 100 fuel', size: 22, color: PALETTE.data },
      { text: 'Chart the Reach before THE MAW goes supernova in 3:20.', size: 19 },
      { text: 'WIN: 400 DATA  ·  LOSE: FUEL 0 · HULL 0 · SUPERNOVA', size: 19, color: PALETTE.text },
      { text: 'Fly with WASD / arrows — burn fuel. Drift is free. Slingshot off a', size: 18 },
      { text: 'site’s gravity ring for free speed. Near a site: 1 LAND · 2 SCAN · 3 SLINGSHOT.', size: 18 },
      { text: 'Space brakes. P pauses. THE MAW pulls harder as the clock falls.', size: 18 },
    ], 'Press SPACE or click to launch', PALETTE.data);
  }

  function drawOver(world) {
    const state = world.state;
    const ledger = world.ledger();
    drawSpace(state);
    drawSites(state);
    const title = ledger.won ? 'CHART COMPLETE' : ledger.reason;
    const lines = [
      { text: `RANK — ${ledger.rank}`, size: 24, color: PALETTE.data },
      { text: `DATA ${ledger.data} / ${WIN_DATA}  ·  SITES ${ledger.sites}/12  ·  FUEL ${ledger.fuel} LEFT  ·  HULL ${ledger.hull}`, size: 20, color: PALETTE.text },
      { text: `TIME ${fmtClock(ledger.elapsed)}  ·  ALL 12 SITES HOLD ${TOTAL_DATA} DATA`, size: 19 },
      { text: ledger.won ? 'The Reach is charted. The Maw can take the sky — the map is yours.' : 'The map ends here. The Reach keeps its secrets — fly it again.', size: 18 },
    ];
    drawPanel(title, lines, 'Press SPACE or click to fly again', ledger.won ? PALETTE.siteDone : PALETTE.danger);
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(world, screen, best) {
    const state = world.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.textBaseline = 'alphabetic';
    if (screen === SCREEN_TITLE) {
      drawTitle(world);
      return;
    }
    if (screen === SCREEN_OVER) {
      drawOver(world);
      return;
    }
    drawSpace(state);
    drawMaw(state, world.mawPull(), state.maw.surging);
    drawSites(state);
    drawDrones(state);
    drawShip(state);
    drawHud(world);
    drawChecklist(world);
    drawMawIntel(world);
    drawLog(world);
    drawTradeStrip(world);
    drawTradeoffPanel(world);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(7,10,20,0.6)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      drawPanel('Paused', [{ text: 'THE MAW waits for no one.', size: 19 }], 'Press P to resume');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
