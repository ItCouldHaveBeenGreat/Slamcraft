import { bodies } from './orbits.mjs?v=slow1';
import { SolarSimulation, launchState } from './simulation.mjs?v=durability1';
import { SolarMap } from './map.mjs?v=durability1';
import { roomAuthority } from './room-authority.mjs?v=durability1';
import { roomsUI } from './room-ui.mjs?v=sailing-menu1';
import { BoostEconomy, launchCost, minStrength, soloStartingBoost } from './boost.mjs?v=bothome1';
import { botPlayer, createBot, pickBotHome } from './playtest-bot.mjs?v=durability1';
import { resourcePanels } from './resource-panels.mjs?v=resources1';

const get = id => document.getElementById(id);
const landing = get('landing');
const gameApp = get('game-app');
const canvas = get('map');
const map = new SolarMap(canvas);
const simulation = new SolarSimulation();
const soloPlayer = { id: 'solo', name: 'You', color: '#7fe9e1' };
let economy = new BoostEconomy();
let authority = roomAuthority(simulation, economy);
let roomMode = 'lobby';
let walletId = soloPlayer.id;
let remoteEconomy = null;
let bot = null;
let soloAimId = 0;
const settings = simulation.settings;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const launchSites = simulation.player.launchSites.map(site => ({
  site, bodyIndex: bodies.findIndex(body => body.id === site.bodyId),
}));
const pointers = new Map();
const view = { aim: null, effects: [], trails: new Map(), ownership: {}, effectDuration: reduceMotion ? 260 : 480 };
const dayReadout = get('sim-day');
const flightCount = get('flight-count');
const aimDetails = get('aim-details');
const thrustReadout = get('thrust');
const updateResources = resourcePanels();
const boostCost = get('boost-cost');
const botToggle = get('bot-toggle');
const aimTime = get('aim-time');
const lastEvent = get('last-event');
const systemButton = get('system-view');
let gesture = null;
let fullSystem = false;

function report(message) {
  lastEvent.textContent = message;
  lastEvent.hidden = false;
}

function registerShot(shot) {
  view.trails.set(shot.id, [shot.position]);
  report(shot.owner && shot.owner.id !== soloPlayer.id ? shot.owner.name + ' launched probe ' + shot.id + '.'
    : 'Probe ' + shot.id + ' launched.');
}

function updateTrails() {
  for (const shot of simulation.shots) {
    const trail = view.trails.get(shot.id) ?? [];
    trail.push(shot.position);
    if (trail.length > 35) trail.shift();
    view.trails.set(shot.id, trail);
  }
}

function showEvent(event, now = performance.now()) {
  view.trails.delete(event.shotId);
  view.effects.push({ position: event.position, start: now, burst: event.type === 'destruction' });
  if (event.capture) report((event.capture.id === walletId ? 'You' : event.capture.name) +
    ' captured ' + event.body.label + '.');
  else if (event.type === 'impact') report('Probe ' + event.shotId + ' hit ' + event.body.label + '.');
  else report('Probe ' + event.shotId + (event.type === 'destruction' ? ' destroyed.' : ' expired.'));
}

function setGesture(value) {
  gesture = value;
  canvas.dataset.gesture = value?.type ?? '';
  if (value?.type !== 'aim') {
    view.aim = null;
    aimDetails.hidden = true;
  }
}

function launchDenied(cost) {
  report('Not enough Boost. This launch costs ' + cost + '.');
}

function playerInput(player, message) {
  const result = authority.receive(player, message);
  if (result?.type === 'launched') registerShot(result.shot);
  return result;
}

function toggleBot(enabled) {
  if (enabled) {
    const bodyId = pickBotHome(economy.owners);
    if (!bodyId) {
      report('The bot needs an unclaimed planet to start.');
      return;
    }
    const player = { ...botPlayer, launchSite: { bodyId } };
    economy.join(player);
    economy.capture(bodyId, player.id);
    bot = createBot(simulation, economy, player, playerInput);
    report('Bot started on ' + bodies.find(body => body.id === bodyId).label + '.');
  } else {
    economy.remove(botPlayer.id);
    authority.forget(botPlayer.id);
    bot = null;
  }
  botToggle.setAttribute('aria-pressed', String(enabled));
  botToggle.textContent = enabled ? 'Remove bot' : 'Add bot';
}

botToggle.addEventListener('click', () => {
  if (roomMode === 'solo') toggleBot(!bot);
});

function showGame(visible) {
  gameApp.hidden = !visible;
  landing.hidden = visible;
  if (visible) {
    map.resize();
    map.fit(false);
    fullSystem = false;
    systemButton.textContent = 'Full system';
  }
}

const network = roomsUI({
  started(mode, player) {
    roomMode = mode;
    setGesture(null);
    pointers.clear();
    botToggle.hidden = mode !== 'solo';
    if (mode === 'ended') return;
    showGame(mode === 'solo');
    toggleBot(false);
    walletId = player?.id ?? soloPlayer.id;
    remoteEconomy = null;
    simulation.sync(settings.startDay, []);
    simulation.nextId = 1;
    economy = new BoostEconomy();
    if (mode === 'waiting-host') economy.join(player);
    if (mode === 'solo') {
      economy.join(soloPlayer, soloStartingBoost);
      economy.capture('earth', walletId);
    }
    authority = roomAuthority(simulation, economy);
    pendingDays = 0;
    dayReadout.textContent = '0.0';
    flightCount.textContent = '0';
    view.trails.clear();
    view.effects = [];
    view.ownership = {};
    lastEvent.hidden = true;
    if (mode === 'solo') toggleBot(true);
  },
  begin(mode) {
    roomMode = mode;
    lastFrame = performance.now();
    showGame(true);
  },
  input(player, message) {
    const result = playerInput(player, message);
    return result?.type === 'launched' ? null : result;
  },
  players(players) {
    if (roomMode === 'host' || roomMode === 'waiting-host') economy.retain(players);
  },
  forget: id => authority.forget(id),
  state(day, shots, balances) {
    const ids = new Set(shots.map(shot => shot.id));
    for (const id of view.trails.keys()) if (!ids.has(id)) view.trails.delete(id);
    for (const shot of shots) if (!view.trails.has(shot.id)) registerShot(shot);
    simulation.sync(day, shots);
    remoteEconomy = balances;
    updateTrails();
  },
  launchDenied,
  aimAccepted(id, snapshot) {
    if (view.aim?.roomId !== id) return;
    view.aim.snapshot = snapshot;
    view.aim.previewDay = null;
  },
  event: showEvent,
});

function position(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
}

function pinchPoints() {
  const [a, b] = pointers.values();
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}

function siteAt(point) {
  return launchSites.find(({ bodyIndex }) => {
    const body = bodies[bodyIndex];
    const center = map.screen(simulation.states[bodyIndex].position);
    return Math.hypot(point.x - center.x, point.y - center.y) <= Math.max(18, body.mapRadius + 8);
  });
}

function setPull(point) {
  const aim = view.aim;
  const dx = point.x - aim.press.x;
  const dy = point.y - aim.press.y;
  const distance = Math.hypot(dx, dy);
  aim.strength = Math.min(1, distance / settings.pullPixels);
  aim.direction = distance ? { x: -dx / distance, y: dy / distance } : { x: 0, y: 0 };
  aim.pull = { x: -aim.direction.x * aim.strength * settings.pullPixels,
    y: aim.direction.y * aim.strength * settings.pullPixels };
  aim.previewDay = null;
  thrustReadout.textContent = Math.round(aim.strength * 100) + ' TU';
  boostCost.textContent = launchCost(aim.strength) + ' Boost';
}

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0) return;
  const point = position(event);
  pointers.set(event.pointerId, point);
  canvas.setPointerCapture(event.pointerId);
  if (pointers.size > 1) {
    setGesture({ type: 'pinch', ...pinchPoints() });
    return;
  }
  const target = siteAt(point);
  if (!target || (roomMode !== 'solo' && !network?.canLaunch)) {
    setGesture({ type: 'pan', id: event.pointerId });
    return;
  }
  const accepted = roomMode === 'solo' ? playerInput(soloPlayer, { type: 'aim', id: ++soloAimId }) : network.input('aim');
  if (!accepted) return;
  setGesture({ type: 'aim', id: event.pointerId });
  view.aim = {
    press: point,
    snapshot: accepted.snapshot ?? launchState(target.site, simulation.states),
    deadline: performance.now() + settings.aimSeconds * 1000,
    reduceMotion,
    roomId: accepted.id,
  };
  setPull(point);
  aimDetails.hidden = false;
});

canvas.addEventListener('pointermove', event => {
  const previous = pointers.get(event.pointerId);
  if (!previous || !gesture) return;
  const point = position(event);
  pointers.set(event.pointerId, point);
  if (gesture.type === 'pinch') {
    const next = pinchPoints();
    map.pan(next.center.x - gesture.center.x, next.center.y - gesture.center.y);
    map.zoom(next.distance / gesture.distance, next.center);
    gesture = { type: 'pinch', ...next };
  } else if (gesture.id === event.pointerId && gesture.type === 'pan') {
    map.pan(point.x - previous.x, point.y - previous.y);
  } else if (gesture.id === event.pointerId && gesture.type === 'aim') {
    setPull(point);
  }
});

function endPointer(event, released) {
  if (!pointers.has(event.pointerId)) return;
  if (gesture?.type === 'aim' && gesture.id === event.pointerId && released) {
    const aim = view.aim;
    setPull(position(event));
    if (performance.now() >= aim.deadline) {
      report('Aim expired. Pull back from Earth again.');
    } else if (aim.strength >= minStrength) {
      const launch = { type: 'launch', id: aim.roomId, direction: aim.direction, strength: aim.strength };
      const result = roomMode === 'solo' ? playerInput(soloPlayer, launch)
        : network?.canLaunch ? network.input('launch', launch) : null;
      if (result?.type === 'launch-denied') launchDenied(result.cost);
    }
  }
  pointers.delete(event.pointerId);
  if (pointers.size >= 2) setGesture({ type: 'pinch', ...pinchPoints() });
  else if (pointers.size === 1) setGesture({ type: 'pan', id: pointers.keys().next().value });
  else setGesture(null);
}

canvas.addEventListener('pointerup', event => endPointer(event, true));
canvas.addEventListener('pointercancel', event => endPointer(event, false));
canvas.addEventListener('lostpointercapture', event => endPointer(event, false));
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  if (gesture?.type === 'aim') return;
  const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? map.height : 1;
  map.zoom(Math.exp(-Math.max(-500, Math.min(500, event.deltaY * factor)) * .002), position(event));
}, { passive: false });

canvas.addEventListener('keydown', event => {
  if (event.key === 'Escape' && gesture?.type === 'aim') setGesture(null);
  else if (event.key === 'ArrowLeft') map.pan(36, 0);
  else if (event.key === 'ArrowRight') map.pan(-36, 0);
  else if (event.key === 'ArrowUp') map.pan(0, 36);
  else if (event.key === 'ArrowDown') map.pan(0, -36);
  else if (event.key === '+' || event.key === '=') map.zoom(1.4);
  else if (event.key === '-') map.zoom(1 / 1.4);
  else return;
  event.preventDefault();
});

get('zoom-in').addEventListener('click', () => map.zoom(1.4));
get('zoom-out').addEventListener('click', () => map.zoom(1 / 1.4));
get('earth-view').addEventListener('click', () => {
  map.centerOn(simulation.states[launchSites[0].bodyIndex].position);
  fullSystem = false;
  systemButton.textContent = 'Full system';
});
systemButton.addEventListener('click', () => {
  fullSystem = !fullSystem;
  map.fit(fullSystem);
  systemButton.textContent = fullSystem ? 'Inner system' : 'Full system';
});
new ResizeObserver(() => map.resize()).observe(canvas);
window.addEventListener('blur', () => {
  pointers.clear();
  setGesture(null);
});

const daysPerSecond = settings.simulationRate / 86400;
let pendingDays = 0;
let lastFrame = performance.now();

function advance(now) {
  while (pendingDays >= settings.tickDays) {
    economy.accrue(settings.tickDays / daysPerSecond);
    for (const event of simulation.step()) {
      if (event.type === 'impact') event.capture = economy.capture(event.body.id, event.ownerId);
      showEvent(event, now);
      if (roomMode === 'host') network.event(event);
    }
    updateTrails();
    pendingDays -= settings.tickDays;
  }
}

function frame(now) {
  if (gameApp.hidden) {
    lastFrame = now;
    requestAnimationFrame(frame);
    return;
  }
  if (roomMode === 'solo' || (roomMode === 'host' && !document.hidden && network.canLaunch)) {
    pendingDays += Math.max(0, Math.min(.2, (now - lastFrame) / 1000)) * daysPerSecond;
    advance(now);
    if (roomMode === 'solo') bot?.(now);
  }
  lastFrame = now;
  const aim = view.aim;
  if (aim) {
    if (now >= aim.deadline) {
      setGesture(null);
      report('Aim expired. Pull back from Earth again.');
    } else {
      aimTime.textContent = Math.ceil((aim.deadline - now) / 1000) + ' s';
      if (aim.previewDay !== simulation.day) {
        aim.preview = aim.strength >= minStrength ? simulation.preview(aim.snapshot, aim.direction, aim.strength) : null;
        aim.previewDay = simulation.day;
      }
    }
  }
  view.effects = view.effects.filter(effect => now - effect.start < view.effectDuration);
  dayReadout.textContent = (simulation.day - settings.startDay).toFixed(1);
  flightCount.textContent = simulation.shots.length;
  const shared = roomMode === 'guest' || roomMode === 'ended' ? remoteEconomy : economy.snapshot();
  view.ownership = shared?.owners ?? view.ownership;
  const balance = shared?.balances?.[walletId];
  updateResources(shared, walletId);
  if (view.aim) boostCost.dataset.unaffordable = String((balance ?? 0) + 1e-9 < launchCost(view.aim.strength));
  if (roomMode === 'host') network.publish(simulation.day, simulation.shots, shared, now);
  map.draw(simulation, view, now);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
