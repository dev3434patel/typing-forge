import type { Rng } from './random';

export interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string;
  gravity: number; drag: number; kind: 'spark' | 'dot' | 'shard';
  angle: number; spin: number;
}

export interface Ring { x: number; y: number; radius: number; max: number; life: number; color: string; width: number }
export interface Floater { x: number; y: number; text: string; life: number; color: string; size: number }

/** Particles, shockwave rings, floating score text and screen shake. */
export class Effects {
  particles: Particle[] = [];
  rings: Ring[] = [];
  floaters: Floater[] = [];
  shakeTime = 0;
  shakePower = 0;
  constructor(private rng: Rng, public reduced = false) {}

  burst(x: number, y: number, count: number, colors: readonly string[], speed = 240, options: Partial<Pick<Particle, 'gravity' | 'drag' | 'kind' | 'size'>> & { life?: number; spread?: number; direction?: number } = {}): void {
    if (this.reduced) return;
    const spread = options.spread ?? Math.PI * 2;
    const direction = options.direction ?? 0;
    for (let index = 0; index < count; index++) {
      const angle = direction - spread / 2 + this.rng() * spread;
      const velocity = speed * (0.25 + this.rng() * 0.9);
      const life = (options.life ?? 0.7) * (0.5 + this.rng() * 0.7);
      this.particles.push({
        x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
        life, max: life, size: (options.size ?? 2.2) * (0.6 + this.rng() * 0.9),
        color: colors[Math.floor(this.rng() * colors.length)], gravity: options.gravity ?? 0,
        drag: options.drag ?? 2.2, kind: options.kind ?? 'spark', angle: this.rng() * Math.PI * 2, spin: (this.rng() - 0.5) * 14,
      });
    }
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  ring(x: number, y: number, max: number, color: string, width = 2): void {
    if (this.reduced) return;
    this.rings.push({ x, y, radius: 4, max, life: 1, color, width });
  }

  float(x: number, y: number, text: string, color: string, size = 15): void {
    this.floaters.push({ x, y, text, life: 1, color, size });
  }

  shake(power: number, time = 0.25): void {
    if (this.reduced) return;
    this.shakePower = Math.max(this.shakePower, power);
    this.shakeTime = Math.max(this.shakeTime, time);
  }

  update(dt: number): void {
    for (const particle of this.particles) {
      particle.life -= dt;
      particle.vx -= particle.vx * particle.drag * dt;
      particle.vy -= particle.vy * particle.drag * dt;
      particle.vy += particle.gravity * dt;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.angle += particle.spin * dt;
    }
    this.particles = this.particles.filter(particle => particle.life > 0);
    for (const ring of this.rings) { ring.life -= dt * 2.2; ring.radius += (ring.max - ring.radius) * Math.min(1, dt * 9); }
    this.rings = this.rings.filter(ring => ring.life > 0);
    for (const floater of this.floaters) { floater.life -= dt * 1.1; floater.y -= 38 * dt; }
    this.floaters = this.floaters.filter(floater => floater.life > 0);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
  }

  offset(): { x: number; y: number } {
    if (this.shakeTime <= 0) return { x: 0, y: 0 };
    const power = this.shakePower * Math.min(1, this.shakeTime / 0.25);
    return { x: (this.rng() - 0.5) * 2 * power, y: (this.rng() - 0.5) * 2 * power };
  }

  render(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const particle of this.particles) {
      const alpha = Math.max(0, particle.life / particle.max);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = particle.color;
      ctx.strokeStyle = particle.color;
      if (particle.kind === 'spark') {
        ctx.lineWidth = particle.size * 0.7;
        ctx.beginPath();
        ctx.moveTo(particle.x, particle.y);
        ctx.lineTo(particle.x - particle.vx * 0.035, particle.y - particle.vy * 0.035);
        ctx.stroke();
      } else if (particle.kind === 'shard') {
        ctx.save();
        ctx.translate(particle.x, particle.y);
        ctx.rotate(particle.angle);
        ctx.fillRect(-particle.size, -particle.size * 0.5, particle.size * 2, particle.size);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (const ring of this.rings) {
      ctx.globalAlpha = Math.max(0, ring.life) * 0.8;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width * ring.life + 0.5;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    for (const floater of this.floaters) {
      ctx.globalAlpha = Math.min(1, floater.life * 1.6);
      ctx.fillStyle = floater.color;
      ctx.font = `700 ${floater.size}px "JetBrains Mono Variable", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(floater.text, floater.x, floater.y);
    }
    ctx.restore();
  }
}

export const PALETTE = {
  bg: '#0B0C0E',
  deep: '#07080A',
  panel: '#131519',
  text: '#F2EDE4',
  dim: '#A39B8E',
  faint: 'rgba(242,237,228,0.35)',
  accent: '#38BDF8',
  amber: '#FFC15E',
  teal: '#3FE0D0',
  red: '#FF5C5C',
  steel: '#8E9AAF',
} as const;

export const MONO = '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace';
export const DISPLAY = '"Chakra Petch", "Chakra Petch Fallback", system-ui, sans-serif';

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const easeOutBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
