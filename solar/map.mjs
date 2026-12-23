import { bodies, orbitPoint } from './orbits.mjs?v=slow1';
import { bodyIncome } from './boost.mjs?v=boost1';

const accent = '#8de9e1';
const earthIndex = bodies.findIndex(body => body.id === 'earth');
const outerDiameter = 2.25 * Math.max(...bodies.map(body => body.axis * (1 + body.e)));
const orbitPaths = bodies.map(body => Array.from({ length: 181 },
  (_, index) => orbitPoint(body, index * Math.PI / 90)));
const belt = Array.from({ length: 390 }, (_, i) => {
  const angle = i * 2.39996323;
  const radius = 1.94 + ((i * 127 + i ** 2 * 13) % 503) / 503 * .88;
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius, brightness: .12 + i % 7 * .035 };
});
const stars = Array.from({ length: 240 }, (_, i) => ({
  x: ((i * 491 + i ** 2 * 7) % 2141) / 2141,
  y: ((i * 659 + i ** 2 * 3) % 2017) / 2017,
  brightness: i % 13 === 0 ? .58 : .12 + i % 7 * .04,
}));

function circle(ctx, x, y, radius, fill, stroke) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export class SolarMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.center = { x: 0, y: 0 };
    this.scale = 100;
    this.resize();
    this.fit(false);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = rect.width;
    this.height = rect.height;
    this.canvas.width = Math.max(1, Math.round(rect.width * dpr));
    this.canvas.height = Math.max(1, Math.round(rect.height * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.background = this.ctx.createRadialGradient(
      this.width * .46, this.height * .48, 0,
      this.width * .46, this.height * .48, Math.max(this.width, this.height) * .75);
    this.background.addColorStop(0, '#131c30');
    this.background.addColorStop(1, '#080b13');
  }

  fit(outer) {
    this.center = { x: 0, y: 0 };
    this.scale = Math.max(.8, Math.min(this.width, this.height) / (outer ? outerDiameter : 4.4));
  }

  centerOn(position) {
    this.fit(false);
    this.center = { ...position };
  }

  screen(point) {
    return { x: (point.x - this.center.x) * this.scale + this.width / 2,
      y: (this.center.y - point.y) * this.scale + this.height / 2 };
  }

  world(point) {
    return { x: this.center.x + (point.x - this.width / 2) / this.scale,
      y: this.center.y - (point.y - this.height / 2) / this.scale };
  }

  pan(dx, dy) {
    this.center.x -= dx / this.scale;
    this.center.y += dy / this.scale;
  }

  zoom(factor, anchor = { x: this.width / 2, y: this.height / 2 }) {
    const before = this.world(anchor);
    this.scale = Math.min(5000, Math.max(.8, this.scale * factor));
    const after = this.world(anchor);
    this.center.x += before.x - after.x;
    this.center.y += before.y - after.y;
  }

  path(points) {
    const ctx = this.ctx;
    ctx.beginPath();
    for (const [index, point] of points.entries()) {
      const { x, y } = this.screen(point);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  draw(simulation, view, now) {
    const ctx = this.ctx;
    ctx.fillStyle = this.background;
    ctx.fillRect(0, 0, this.width, this.height);
    for (const star of stars) {
      ctx.fillStyle = 'rgba(208,225,255,' + star.brightness + ')';
      ctx.fillRect(star.x * this.width, star.y * this.height, 1.3, 1.3);
    }

    for (const rock of belt) {
      const { x, y } = this.screen(rock);
      ctx.fillStyle = 'rgba(213,184,153,' + rock.brightness + ')';
      ctx.fillRect(x, y, 1.2, 1.2);
    }
    ctx.lineWidth = 1;
    for (let i = 1; i < bodies.length; i++) {
      ctx.strokeStyle = i === earthIndex ? '#345772' : '#364058aa';
      if (!bodies[i].beltMember) this.path(orbitPaths[i]);
    }
    this.drawBodies(simulation.states, view.ownership);

    for (const shot of simulation.shots) {
      ctx.strokeStyle = shot.owner ? shot.owner.color + 'a8' : '#f1bd728e';
      this.path(view.trails.get(shot.id) ?? []);
      const { x, y } = this.screen(shot.position);
      circle(ctx, x, y, 3, shot.owner?.color ?? '#ffe7ad');
    }
    for (const effect of view.effects) {
      const progress = (now - effect.start) / view.effectDuration;
      const { x, y } = this.screen(effect.position);
      ctx.globalAlpha = Math.max(0, 1 - progress);
      circle(ctx, x, y, 3 + 16 * progress, null, '#ffdc9e');
      circle(ctx, x, y, Math.max(1, 4 * (1 - progress)), '#fff1c8');
      if (effect.burst) {
        for (let i = 0; i < 7; i++) {
          const angle = i * Math.PI * 2 / 7;
          const distance = 4 + 17 * progress;
          circle(ctx, x + Math.cos(angle) * distance, y + Math.sin(angle) * distance,
            Math.max(.7, 2 * (1 - progress)), i % 2 ? '#ffab85' : '#fff1c8');
        }
      }
    }
    ctx.globalAlpha = 1;
    if (view.aim) this.drawAim(view.aim, simulation.states, now);
  }

  drawBodies(states, ownership) {
    const ctx = this.ctx;
    const onScreen = [];
    for (const [index, body] of bodies.entries()) {
      const { x, y } = this.screen(states[index].position);
      const radius = body.id === 'sun' ? body.hitRadius * this.scale : body.mapRadius;
      if (x < -radius || x > this.width + radius || y < -radius || y > this.height + radius) continue;
      if (body.id === 'sun') {
        const glow = ctx.createRadialGradient(x, y, radius * .6, x, y, radius * 2.6);
        glow.addColorStop(0, '#f9b45b60');
        glow.addColorStop(1, '#f9b45b00');
        circle(ctx, x, y, radius * 2.6, glow);
      }
      const owner = ownership[body.id];
      if (owner || index === earthIndex) circle(ctx, x, y, radius + 6, null, owner?.color ?? accent);
      const shading = ctx.createRadialGradient(x - radius * .28, y - radius * .34, 0,
        x, y, radius * 1.05);
      shading.addColorStop(0, body.id === 'sun' ? '#ffebaf' : body.color);
      shading.addColorStop(.64, body.color);
      shading.addColorStop(1, body.id === 'sun' ? '#e99142' : '#273040');
      circle(ctx, x, y, radius, shading);
      if (body.id === 'saturn') {
        ctx.beginPath();
        ctx.ellipse(x, y, radius * 1.65, radius * .36, -.27, 0, 2 * Math.PI);
        ctx.strokeStyle = '#e0c998ae';
        ctx.stroke();
      }
      onScreen.push({ body, radius, x, y, owner });
    }
    for (const { body, radius, x, y, owner } of onScreen) {
      ctx.font = (body.id === 'earth' ? '600 ' : '') + '12px system-ui';
      const left = x + radius + (body.id === 'earth' ? 10 : 6);
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#090d16';
      const label = body.label + ' · +' + bodyIncome(body.id) + '/s';
      ctx.strokeText(label, left, y + 4);
      ctx.fillStyle = owner?.color ?? (body.id === 'earth' ? accent : '#c4cee0');
      ctx.fillText(label, left, y + 4);
    }
    ctx.lineWidth = 1;
  }

  drawAim(aim, states, now) {
    const ctx = this.ctx;
    const start = this.screen(aim.snapshot.position);
    const jitter = aim.strength >= .9 && !aim.reduceMotion ? Math.sin(now / 17) * 2 : 0;
    const end = { x: start.x + aim.pull.x + jitter, y: start.y + aim.pull.y - jitter };
    const color = aim.strength >= .9 ? '#ffd88e' : accent;
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = color;
    if (aim.preview) {
      ctx.setLineDash([3, 4]);
      this.path(aim.preview.points);
      ctx.setLineDash([]);
      if (aim.preview.event?.type === 'impact') {
        const hit = this.screen(aim.preview.event.position);
        const body = aim.preview.event.body;
        const target = this.screen(states[bodies.indexOf(body)].position);
        const targetRadius = body.id === 'sun' ? body.hitRadius * this.scale : body.mapRadius;
        ctx.setLineDash([2, 4]);
        ctx.strokeStyle = '#fff';
        ctx.beginPath();
        ctx.moveTo(hit.x, hit.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
        circle(ctx, target.x, target.y, targetRadius + 5, null, '#fff');
        ctx.setLineDash([]);
        circle(ctx, hit.x, hit.y, 5, null, '#fff');
      }
    }
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    circle(ctx, start.x, start.y, 5, '#101927', color);
    circle(ctx, end.x, end.y, 4, color);
    ctx.lineWidth = 1;
  }
}
