import { bodies, orbitalState } from './orbits.mjs?v=belt2';

export const defaults = Object.freeze({
  startDay: 0,
  simulationRate: 220000,
  tickDays: .125,
  aimSeconds: 15,
  pullPixels: 100,
  maxLaunchSpeed: .117, // AU per simulated day
  previewTicks: 200,
  lifetimeDays: 365.25,
  projectileRadius: .0015,
});

// Amplify projectile bends without changing the bodies' mapped orbits.
const solarGravity = 4;
const planetGravity = 45;
const earthMu = bodies.find(body => body.id === 'earth').mu;
const probeMu = bodies.map(body => body.id === 'sun' ? body.mu * solarGravity
  : earthMu * planetGravity * (body.mu / earthMu) ** .72);

const stateAt = day => bodies.map(body => orbitalState(body, day));

function tickAt(day, states, tickDays) {
  return { day, duration: tickDays, states, nextStates: stateAt(day + tickDays) };
}

function bodyPosition(tick, i, elapsed) {
  const { x, y } = tick.states[i].position;
  const target = tick.nextStates[i].position;
  const fraction = elapsed / tick.duration;
  return { x: x + (target.x - x) * fraction, y: y + (target.y - y) * fraction };
}

function gravity(tick, elapsed, position, speed) {
  let x = 0;
  let y = 0;
  let step = .05;
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i];
    const center = bodyPosition(tick, i, elapsed);
    const dx = center.x - position.x;
    const dy = center.y - position.y;
    // Use the surface density limit inside the physical radius. The larger
    // gameplay hit region is independent of this force calculation.
    const distance = Math.sqrt(Math.max(body.radiusSquared, dx ** 2 + dy ** 2));
    // Strengthen the field outside the hit radius. Keep the departure
    // surface well-conditioned and avoid a force discontinuity.
    const blend = Math.max(0, Math.min(1, distance / body.hitRadius - 1));
    const boosted = body.id === 'sun' ? probeMu[i]
      : body.mu + (probeMu[i] - body.mu) * blend;
    const factor = boosted / distance ** 3;
    x += dx * factor;
    y += dy * factor;
    // Refine near a body and during fast flybys.
    if (distance < body.hitRadius * 2) {
      const relativeSpeed = speed + .025;
      step = Math.min(step, .18 / Math.sqrt(factor), .4 * distance / relativeSpeed);
    }
  }
  return { x, y, step };
}

function firstContact(start, end, radius) {
  const c = start.x ** 2 + start.y ** 2 - radius ** 2;
  if (c <= 0) return 0;
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const a = dx ** 2 + dy ** 2;
  const b = start.x * dx + start.y * dy;
  const discriminant = b ** 2 - a * c;
  if (a === 0 || b >= 0 || discriminant < 0) return Infinity;
  const contact = c / (-b + Math.sqrt(discriminant));
  return contact <= 1 ? contact : Infinity;
}

function detectImpact(shot, destination, tick, start, end) {
  let hit = null;
  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i];
    const from = bodyPosition(tick, i, start);
    const to = bodyPosition(tick, i, end);
    const a = { x: shot.position.x - from.x, y: shot.position.y - from.y };
    const b = { x: destination.x - to.x, y: destination.y - to.y };
    const radius = body.hitRadius + shot.radius;
    if (body.id === shot.source && !shot.clearOfSource) {
      if (a.x ** 2 + a.y ** 2 <= radius ** 2) {
        shot.clearOfSource = b.x ** 2 + b.y ** 2 > radius ** 2;
        continue;
      }
      shot.clearOfSource = true;
    }
    const fraction = firstContact(a, b, radius);
    if (fraction < (hit?.fraction ?? Infinity)) hit = { body, fraction };
  }
  return hit;
}

export function launchState(site, states) {
  const index = bodies.findIndex(body => body.id === site.bodyId);
  if (index === -1) return null;
  return { bodyId: site.bodyId, position: { ...states[index].position },
    velocity: { ...states[index].velocity } };
}

export function makeProjectile(snapshot, direction, strength, day, settings, id) {
  const speed = Math.min(1, Math.max(0, strength)) * settings.maxLaunchSpeed;
  return {
    id,
    source: snapshot.bodyId,
    position: { ...snapshot.position },
    velocity: { x: snapshot.velocity.x + direction.x * speed,
      y: snapshot.velocity.y + direction.y * speed },
    radius: settings.projectileRadius,
    expires: day + settings.lifetimeDays,
    clearOfSource: false,
  };
}

function advanceProjectile(shot, tick) {
  const limit = Math.min(tick.duration, Math.max(0, shot.expires - tick.day));
  let elapsed = 0;
  while (elapsed < limit - 1e-10) {
    const speed = Math.hypot(shot.velocity.x, shot.velocity.y);
    const first = gravity(tick, elapsed, shot.position, speed);
    const step = Math.min(limit - elapsed, first.step);
    const x = shot.position.x + (shot.velocity.x + first.x * step * .5) * step;
    const y = shot.position.y + (shot.velocity.y + first.y * step * .5) * step;
    const next = { x, y };
    const hit = detectImpact(shot, next, tick, elapsed, elapsed + step);
    if (hit) {
      const position = {
        x: shot.position.x + (x - shot.position.x) * hit.fraction,
        y: shot.position.y + (y - shot.position.y) * hit.fraction,
      };
      return { type: 'impact', body: hit.body, position, ownerId: shot.owner?.id,
        day: tick.day + elapsed + step * hit.fraction, shotId: shot.id };
    }
    const second = gravity(tick, elapsed + step, next, speed);
    shot.velocity.x += (first.x + second.x) * step * .5;
    shot.velocity.y += (first.y + second.y) * step * .5;
    shot.position = next;
    elapsed += step;
  }
  if (shot.expires <= tick.day + tick.duration + 1e-10) {
    return { type: 'expiry', position: shot.position, day: shot.expires, shotId: shot.id };
  }
  return null;
}

export class SolarSimulation {
  constructor(settings = {}) {
    this.settings = { ...defaults, ...settings };
    this.day = this.settings.startDay;
    this.states = stateAt(this.day);
    this.shots = [];
    this.nextId = 1;
    const { maxLaunchSpeed, previewTicks, lifetimeDays, projectileRadius } = this.settings;
    this.player = {
      id: 'local',
      launchSites: [{ bodyId: 'earth' }],
      launchProfile: { maxLaunchSpeed, previewTicks, lifetimeDays, projectileRadius },
    };
  }

  launch(snapshot, direction, strength) {
    const shot = makeProjectile(snapshot, direction, strength,
      this.day, this.player.launchProfile, this.nextId++);
    this.shots.push(shot);
    return shot;
  }

  sync(day, shots) {
    this.day = day;
    this.states = stateAt(day);
    this.shots = shots;
  }

  step() {
    const tick = tickAt(this.day, this.states, this.settings.tickDays);
    const active = [];
    const events = [];
    for (const shot of this.shots) {
      const event = advanceProjectile(shot, tick);
      if (event) events.push(event);
      else active.push(shot);
    }
    this.day += tick.duration;
    this.states = tick.nextStates;
    this.shots = active;
    return events;
  }

  preview(snapshot, direction, strength, ticks = this.player.launchProfile.previewTicks) {
    const profile = this.player.launchProfile;
    const shot = makeProjectile(snapshot, direction, strength, this.day, profile);
    let day = this.day;
    let states = this.states;
    const points = [shot.position];
    let event = null;
    for (let i = 0; i < ticks; i++) {
      const tick = tickAt(day, states, this.settings.tickDays);
      event = advanceProjectile(shot, tick);
      points.push(event?.position ?? shot.position);
      if (event) break;
      day += tick.duration;
      states = tick.nextStates;
    }
    return { points, event };
  }
}
