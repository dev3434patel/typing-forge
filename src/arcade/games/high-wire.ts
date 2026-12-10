import { quotes } from '@/lib/quotes';
import { DISPLAY, PALETTE, clamp } from '../core/fx';
import { TextTape } from '../core/tape';
import { Backdrop } from '../core/backdrop';
import { wordStream } from '../core/words';
import type { GameContext, GameHud, SkillGame } from './types';

/**
 * High Wire: a walker crosses a wire over a night city. Correct letters move
 * them forward; each wrong key knocks their balance. Too much tilt and they fall.
 */
interface Building { x: number; w: number; h: number; windows: number[] }

const FALL_ANGLE = 0.9;
const SPAN = 560;
const SETTINGS = {
  easy: { impulse: 0.6, gust: 0.25, sentences: false },
  normal: { impulse: 0.78, gust: 0.4, sentences: true },
  hard: { impulse: 0.95, gust: 0.6, sentences: true },
} as const;

export class HighWire implements SkillGame {
  readonly id = 'high-wire' as const;
  score = 0;
  over = false;
  private width = 800;
  private height = 600;
  private scale = 1;
  private sky = new Backdrop((ctx, w, h) => {
    const s = this.scale;
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#05070C');
    sky.addColorStop(0.55, '#0B1018');
    sky.addColorStop(1, '#1A130D');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Moon
    const moonX = w * 0.78;
    const moonY = h * 0.18;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 10, moonX, moonY, 140 * s);
    moonGlow.addColorStop(0, 'rgba(255,233,194,0.18)');
    moonGlow.addColorStop(1, 'rgba(255,233,194,0)');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#F4E6C9';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 26 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0B1018';
    ctx.beginPath();
    ctx.arc(moonX + 10 * s, moonY - 6 * s, 24 * s, 0, Math.PI * 2);
    ctx.fill();
  });
  private fog = new Backdrop((ctx, w, h) => {
    const fog = ctx.createLinearGradient(0, 0, 0, h);
    fog.addColorStop(0, 'rgba(255,138,42,0)');
    fog.addColorStop(1, 'rgba(255,138,42,0.12)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 0, w, h);
  });
  private tape: TextTape;
  private angle = 0;
  private spin = 0;
  private walkerX = 0;
  private walkPhase = 0;
  private consecutive = 0;
  private idle = 0;
  private time = 0;
  private falling = false;
  private fallY = 0;
  private fallV = 0;
  private fallTimer = 0;
  private sentenceErrors = 0;
  private sentences = 0;
  private sentenceEnds: number[] = [];
  private far: Building[] = [];
  private near: Building[] = [];
  private quoteIndex: number;
  private settings: (typeof SETTINGS)[keyof typeof SETTINGS];
  private started = false;
  private bonus = 0;

  constructor(private ctx: GameContext) {
    this.settings = SETTINGS[(ctx.variant as keyof typeof SETTINGS)] ?? SETTINGS.normal;
    this.quoteIndex = Math.floor(ctx.rng() * quotes.length);
    this.tape = new TextTape('');
    for (let index = 0; index < 4; index++) this.addSentence();
    this.resize(ctx.width, ctx.height);
    const city = (count: number, minH: number, maxH: number, spread: number): Building[] => {
      const list: Building[] = [];
      let x = 0;
      for (let index = 0; index < count; index++) {
        const w = 40 + ctx.rng() * 70;
        const windows = Array.from({ length: 24 }, () => ctx.rng());
        list.push({ x, w, h: minH + ctx.rng() * (maxH - minH), windows });
        x += w + ctx.rng() * spread;
      }
      return list;
    };
    this.far = city(40, 0.18, 0.42, 6);
    this.near = city(30, 0.12, 0.3, 30);
  }

  private addSentence(): void {
    let sentence: string;
    if (this.settings.sentences) {
      sentence = quotes[this.quoteIndex % quotes.length].text;
      this.quoteIndex++;
    } else sentence = wordStream(this.ctx.rng, 12, this.ctx.focus, 7);
    this.tape.append((this.tape.text ? ' ' : '') + sentence);
    this.sentenceEnds.push(this.tape.text.length);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scale = clamp(Math.min(width / 900, height / 700), 0.6, 1.25);
  }

  private get charPx() { return 9 * this.scale; }
  private get wireBase() { return this.height * 0.5; }
  private wireY(worldX: number): number {
    const frac = ((worldX % SPAN) + SPAN) % SPAN / SPAN;
    return this.wireBase + Math.sin(frac * Math.PI) * 26 * this.scale + Math.sin(this.time * 1.3 + worldX * 0.01) * 1.5 * Math.abs(this.angle) * 6;
  }

  update(dt: number, now: number): void {
    this.time += dt;
    this.ctx.fx.update(dt);
    this.tape.update(dt);
    if (this.over) return;
    if (this.falling) {
      this.fallV += 900 * dt;
      this.fallY += this.fallV * dt;
      this.angle += Math.sign(this.angle || 1) * dt * 3;
      this.fallTimer -= dt;
      if (this.fallTimer <= 0) this.over = true;
      return;
    }
    const target = this.tape.index * this.charPx;
    const before = this.walkerX;
    this.walkerX += (target - this.walkerX) * Math.min(1, dt * 6);
    this.walkPhase += (this.walkerX - before) * 0.09;
    if (this.started) this.idle += dt;
    // Balance: a damped spring that errors and wind push around.
    const k = 3.2;
    const c = 1.5;
    this.spin += (-k * this.angle - c * this.spin) * dt;
    if (this.started && this.idle > 2.4) {
      this.spin += (this.ctx.rng() - 0.5) * this.settings.gust * dt * 8 + Math.sign(this.angle || 1) * this.settings.gust * dt;
    }
    this.angle += this.spin * dt;
    if (Math.abs(this.angle) >= FALL_ANGLE) this.fall();
    while (this.sentenceEnds.length < 3 || this.sentenceEnds[this.sentenceEnds.length - 3] < this.tape.index + 80) this.addSentence();
    void now;
  }

  private fall(): void {
    this.falling = true;
    this.fallTimer = 1.6;
    this.ctx.audio.over();
    this.ctx.fx.shake(8, 0.4);
  }

  type(char: string, now: number): void {
    if (this.over || this.falling) return;
    this.started = true;
    this.idle = 0;
    if (this.tape.type(char)) {
      this.ctx.stats.hit(now);
      this.consecutive = 0;
      this.spin *= 0.9;
      this.angle *= 0.985;
      this.ctx.audio.step();
      if (this.sentenceEnds.includes(this.tape.index)) {
        this.sentences++;
        const clean = this.sentenceErrors === 0;
        this.sentenceErrors = 0;
        if (clean) {
          this.ctx.fx.float(this.walkerScreenX(), this.wireY(this.walkerX) - 90 * this.scale, 'Clean sentence +200', PALETTE.teal, 14 * this.scale + 2);
          this.bonus += 200;
          this.ctx.audio.wave();
        }
      }
      this.score = Math.round(this.tape.index * 2.5) + this.bonus;
    } else {
      this.ctx.stats.miss();
      this.ctx.audio.miss();
      this.consecutive++;
      this.sentenceErrors++;
      const direction = Math.abs(this.angle) > 0.08 ? Math.sign(this.angle) : this.ctx.rng() < 0.5 ? -1 : 1;
      this.spin += direction * this.settings.impulse * (1 + 0.3 * (this.consecutive - 1));
    }
  }

  private walkerScreenX() { return this.width * 0.34; }

  demoKey(): string | null { return this.tape.current ?? null; }

  hud(): GameHud {
    const meters = Math.round(this.tape.index * 0.4);
    return {
      score: this.score,
      items: [
        { label: 'Distance', value: `${meters} m` },
        { label: 'Sentences', value: String(this.sentences) },
      ],
      danger: clamp(Math.abs(this.angle) / FALL_ANGLE, 0, 1),
      dangerLabel: 'Balance',
    };
  }

  resultLine(): string { return `Walked ${Math.round(this.tape.index * 0.4)} m · ${this.sentences} sentences`; }

  render(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this;
    const s = this.scale;
    // Sky and moon
    this.sky.draw(ctx, w, h, 0, 0, String(s));
    const camera = this.walkerX;
    this.drawCity(ctx, this.far, camera * 0.12, '#0E131B', 'rgba(255,193,94,0.25)', h * 0.98);
    this.drawCity(ctx, this.near, camera * 0.35, '#0A0D12', 'rgba(255,193,94,0.5)', h * 1.02);
    this.fog.draw(ctx, w, h * 0.4, 0, h * 0.6);

    const shake = this.ctx.fx.offset();
    ctx.save();
    ctx.translate(shake.x, shake.y);
    const screen = (worldX: number) => this.walkerScreenX() + (worldX - camera);
    // Posts and wire
    const firstPost = Math.floor((camera - this.walkerScreenX()) / SPAN) - 1;
    const lastPost = Math.ceil((camera + w) / SPAN) + 1;
    for (let post = firstPost; post <= lastPost; post++) {
      const x = screen(post * SPAN);
      const top = this.wireBase - 6 * s;
      ctx.fillStyle = '#1C1F25';
      ctx.fillRect(x - 3 * s, top, 6 * s, h - top);
      ctx.fillStyle = '#2B2F37';
      ctx.fillRect(x - 12 * s, top - 4 * s, 24 * s, 5 * s);
      const blink = (Math.sin(this.time * 3 + post) + 1) / 2;
      ctx.fillStyle = `rgba(255,92,92,${0.4 + blink * 0.6})`;
      ctx.beginPath();
      ctx.arc(x, top - 9 * s, 3 * s, 0, Math.PI * 2);
      ctx.fill();
      if (post > 0 && post % 1 === 0) {
        ctx.fillStyle = PALETTE.dim;
        ctx.font = `500 ${Math.round(11 * s + 2)}px ${DISPLAY}`;
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.round((post * SPAN) / this.charPx * 0.4)} m`, x, top - 18 * s);
      }
    }
    ctx.strokeStyle = 'rgba(242,237,228,0.75)';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    for (let x = -10; x <= w + 10; x += 8) {
      const worldX = camera + (x - this.walkerScreenX());
      const y = this.wireY(worldX);
      if (x === -10) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    this.drawWalker(ctx);
    this.ctx.fx.render(ctx);
    ctx.restore();
    this.tape.render(ctx, w, h - 58 * s - 10, s);
    // Balance gauge over the walker
    if (!this.falling) {
      const gx = this.walkerScreenX();
      const gy = this.wireBase - 150 * s;
      const gw = 120 * s;
      ctx.fillStyle = 'rgba(242,237,228,0.12)';
      ctx.fillRect(gx - gw / 2, gy, gw, 3);
      const danger = Math.abs(this.angle) / FALL_ANGLE;
      ctx.fillStyle = danger > 0.66 ? PALETTE.red : danger > 0.33 ? PALETTE.amber : PALETTE.teal;
      const marker = gx + clamp(this.angle / FALL_ANGLE, -1, 1) * gw / 2;
      ctx.fillRect(marker - 3, gy - 4, 6, 11);
      ctx.fillStyle = 'rgba(242,237,228,0.4)';
      ctx.fillRect(gx - 0.5, gy - 3, 1, 9);
    }
  }

  private drawCity(ctx: CanvasRenderingContext2D, city: Building[], offset: number, color: string, windowColor: string, base: number): void {
    const total = city[city.length - 1].x + city[city.length - 1].w + 40;
    const shift = offset % total;
    for (let repeat = -1; repeat <= 1; repeat++) {
      for (const building of city) {
        const x = building.x - shift + repeat * total;
        if (x > this.width || x + building.w < 0) continue;
        const height = building.h * this.height;
        const top = base - height;
        ctx.fillStyle = color;
        ctx.fillRect(x, top, building.w, height);
        ctx.fillStyle = windowColor;
        const cols = Math.max(2, Math.floor(building.w / 14));
        const rows = Math.floor(height / 18);
        for (let row = 0; row < rows; row++) {
          for (let col = 0; col < cols; col++) {
            const lit = building.windows[(row * cols + col) % building.windows.length];
            if (lit > 0.72) ctx.fillRect(x + 6 + col * 14, top + 8 + row * 18, 4, 6);
          }
        }
      }
    }
  }

  private drawWalker(ctx: CanvasRenderingContext2D): void {
    const s = this.scale;
    const x = this.walkerScreenX();
    const footY = this.wireY(this.walkerX) + this.fallY;
    ctx.save();
    ctx.translate(x, footY);
    ctx.rotate(this.angle);
    ctx.strokeStyle = '#F2EDE4';
    ctx.fillStyle = '#F2EDE4';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.2 * s;
    const stride = Math.sin(this.walkPhase) * 7 * s;
    // Legs
    ctx.beginPath();
    ctx.moveTo(0, -30 * s);
    ctx.lineTo(stride, 0);
    ctx.moveTo(0, -30 * s);
    ctx.lineTo(-stride, 0);
    ctx.stroke();
    // Torso
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(0, -30 * s);
    ctx.lineTo(0, -58 * s);
    ctx.stroke();
    // Head
    ctx.beginPath();
    ctx.arc(0, -66 * s, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
    // Arms and balance pole
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(0, -52 * s);
    ctx.lineTo(-14 * s, -44 * s);
    ctx.moveTo(0, -52 * s);
    ctx.lineTo(14 * s, -44 * s);
    ctx.stroke();
    ctx.save();
    ctx.translate(0, -44 * s);
    ctx.rotate(-this.angle * 0.6 + (this.falling ? this.time * 8 : 0));
    ctx.strokeStyle = PALETTE.orange;
    ctx.lineWidth = 2.5 * s;
    ctx.beginPath();
    ctx.moveTo(-64 * s, 6 * s);
    ctx.quadraticCurveTo(0, -4 * s, 64 * s, 6 * s);
    ctx.stroke();
    ctx.fillStyle = PALETTE.orange;
    ctx.fillRect(-66 * s, 4 * s, 5 * s, 5 * s);
    ctx.fillRect(61 * s, 4 * s, 5 * s, 5 * s);
    ctx.restore();
    ctx.restore();
  }
}
