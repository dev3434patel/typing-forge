import { comboMultiplier } from '../core/metrics';
import { DISPLAY, MONO, PALETTE, clamp, roundRect } from '../core/fx';
import { pickWord } from '../core/words';
import { Backdrop } from '../core/backdrop';
import type { GameContext, GameHud, SkillGame } from './types';

/**
 * Sky Strike: words dive at the player's sparrow. The first letter locks a
 * target, every correct letter fires a bolt, the last one destroys it.
 */
type Kind = 'drone' | 'heavy' | 'mini' | 'carrier';

interface Enemy {
  id: number;
  word: string;
  kind: Kind;
  typed: number;
  landed: number;
  doomed: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  phase: number;
  flash: number;
  age: number;
  spawnTimer: number;
}

interface Bolt { x: number; y: number; px: number; py: number; target: Enemy; speed: number }
interface Star { x: number; y: number; z: number }

const SETTINGS = {
  easy: { speed: 0.72, startWave: 1, shields: 4 },
  normal: { speed: 1, startWave: 1, shields: 3 },
  hard: { speed: 1.28, startWave: 4, shields: 3 },
  daily: { speed: 1, startWave: 2, shields: 3 },
} as const;

export class SkyStrike implements SkillGame {
  readonly id = 'sky-strike' as const;
  score = 0;
  over = false;
  private width = 800;
  private height = 600;
  private scale = 1;
  private sky = new Backdrop((ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#06070A');
    sky.addColorStop(0.7, '#0B0D12');
    sky.addColorStop(1, '#14110E');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w / 2, h * 1.05, 10, w / 2, h * 1.05, h * 0.75);
    glow.addColorStop(0, 'rgba(56,189,248,0.16)');
    glow.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
  });
  // Drawn at full strength once; the pulse and danger level scale it with globalAlpha.
  private vignette = new Backdrop((ctx, w, h) => {
    // The layer covers the scene plus a 20px margin on every side (for shake).
    const inner = (h - 40) * 0.3;
    const outer = Math.max(w - 40, h - 40) * 0.75;
    const vignette = ctx.createRadialGradient(w / 2, h / 2, inner, w / 2, h / 2, outer);
    vignette.addColorStop(0, 'rgba(255,92,92,0)');
    vignette.addColorStop(1, 'rgba(255,92,92,1)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, w, h);
  });
  private enemies: Enemy[] = [];
  private bolts: Bolt[] = [];
  private stars: Star[] = [];
  private target: Enemy | null = null;
  private nextId = 1;
  private wave: number;
  private waveState: 'intro' | 'fight' = 'intro';
  private waveTimer = 1.6;
  private spawnQueue = 0;
  private spawnTimer = 0;
  private shields: number;
  private maxShields: number;
  private emp = 1;
  private shipAngle = -Math.PI / 2;
  private shipFlash = 0;
  private shipRecoil = 0;
  private time = 0;
  private kills = 0;
  private settings: (typeof SETTINGS)[keyof typeof SETTINGS];
  private recent = new Set<string>();
  private deathTimer = 0;

  constructor(private ctx: GameContext) {
    this.settings = SETTINGS[(ctx.variant as keyof typeof SETTINGS)] ?? SETTINGS.normal;
    this.wave = this.settings.startWave;
    this.shields = this.maxShields = this.settings.shields;
    this.resize(ctx.width, ctx.height);
    for (let index = 0; index < 140; index++) this.stars.push({ x: ctx.rng(), y: ctx.rng(), z: 0.2 + ctx.rng() * 0.8 });
    this.spawnQueue = this.waveSize();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scale = clamp(Math.min(width / 760, height / 620), 0.7, 1.6);
  }

  private get shipX() { return this.width / 2; }
  private get shipY() { return this.height - 58 * this.scale - 12; }
  private waveSize() { return Math.min(28, 6 + Math.round(this.wave * 2)); }

  private wordFor(kind: Kind): string {
    const avoidFirst = new Set(this.enemies.filter(enemy => !enemy.doomed).map(enemy => enemy.word[0]));
    const wave = this.wave;
    const range: [number, number] = kind === 'mini' ? [2, 3]
      : kind === 'carrier' ? [9, 12]
      : kind === 'heavy' ? [Math.min(9, 6 + Math.floor(wave / 4)), Math.min(11, 8 + Math.floor(wave / 3))]
      : [Math.min(5, 3 + Math.floor(wave / 4)), Math.min(8, 4 + Math.floor(wave / 2))];
    const word = pickWord(this.ctx.rng, { minLength: range[0], maxLength: range[1], avoidFirst, focus: this.ctx.focus, focusBias: 0.4, recent: this.recent });
    this.recent.add(word);
    if (this.recent.size > 30) this.recent.delete(this.recent.values().next().value as string);
    return word;
  }

  private spawn(kind: Kind, x?: number, y?: number): void {
    const s = this.scale;
    const base = (44 + this.wave * 5) * this.settings.speed * (this.height / 720);
    const speed = kind === 'carrier' ? base * 0.32 : kind === 'heavy' ? base * 0.62 : kind === 'mini' ? base * 1.35 : base * (0.85 + this.ctx.rng() * 0.3);
    const enemy: Enemy = {
      id: this.nextId++, word: this.wordFor(kind), kind, typed: 0, landed: 0, doomed: false,
      x: x ?? this.width * (0.12 + this.ctx.rng() * 0.76), y: y ?? -30 * s,
      vx: 0, vy: speed, speed: Math.min(speed, 180 * (this.height / 720)), phase: this.ctx.rng() * Math.PI * 2, flash: 0, age: 0,
      spawnTimer: 2.6,
    };
    this.enemies.push(enemy);
  }

  update(dt: number, now: number): void {
    this.time += dt;
    const fx = this.ctx.fx;
    fx.update(dt);
    const warp = this.waveState === 'intro' ? 3.2 : 1;
    for (const star of this.stars) {
      star.y += dt * 0.035 * star.z * warp;
      if (star.y > 1) { star.y -= 1; star.x = this.ctx.rng(); }
    }
    this.shipFlash = Math.max(0, this.shipFlash - dt * 4);
    this.shipRecoil = Math.max(0, this.shipRecoil - dt * 30);
    if (this.over) return;
    if (this.shields <= 0) {
      this.deathTimer -= dt;
      if (this.deathTimer <= 0) this.over = true;
      this.updateBolts(dt);
      return;
    }
    if (this.waveState === 'intro') {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) { this.waveState = 'fight'; this.spawnTimer = 0.2; }
    } else {
      this.spawnTimer -= dt;
      if (this.spawnQueue > 0 && this.spawnTimer <= 0) {
        const remaining = this.spawnQueue;
        const boss = this.wave % 5 === 0 && remaining === this.waveSize();
        const heavy = !boss && this.wave >= 3 && this.ctx.rng() < Math.min(0.3, 0.08 + this.wave * 0.02);
        this.spawn(boss ? 'carrier' : heavy ? 'heavy' : 'drone');
        this.spawnQueue--;
        this.spawnTimer = Math.max(0.45, 1.7 - this.wave * 0.09) * (0.7 + this.ctx.rng() * 0.6) / this.settings.speed;
      }
      if (this.spawnQueue === 0 && this.enemies.length === 0) {
        this.wave++;
        this.waveState = 'intro';
        this.waveTimer = 1.8;
        this.spawnQueue = this.waveSize();
        if (this.wave % 5 === 1 && this.emp < 3) this.emp++;
        this.ctx.audio.wave();
      }
    }
    const tx = this.shipX;
    const ty = this.shipY;
    for (const enemy of this.enemies) {
      enemy.age += dt;
      enemy.flash = Math.max(0, enemy.flash - dt * 6);
      const dx = tx - enemy.x;
      const dy = ty - enemy.y;
      const distance = Math.hypot(dx, dy) || 1;
      const wobble = enemy.kind === 'drone' ? Math.sin(enemy.age * 1.6 + enemy.phase) * 0.35 : 0;
      const dirX = dx / distance + (-dy / distance) * wobble;
      const dirY = dy / distance + (dx / distance) * wobble;
      const steer = enemy.kind === 'carrier' ? 0.6 : 2.2;
      enemy.vx += (dirX * enemy.speed - enemy.vx) * Math.min(1, dt * steer);
      enemy.vy += (dirY * enemy.speed - enemy.vy) * Math.min(1, dt * steer);
      enemy.x += enemy.vx * dt;
      enemy.y += enemy.vy * dt;
      if (enemy.kind === 'carrier' && !enemy.doomed && enemy.y > 20) {
        enemy.spawnTimer -= dt;
        if (enemy.spawnTimer <= 0) {
          enemy.spawnTimer = Math.max(1.6, 3.4 - this.wave * 0.05);
          this.spawn('mini', enemy.x + (this.ctx.rng() - 0.5) * 60 * this.scale, enemy.y + 20 * this.scale);
        }
      }
      if (distance < (enemy.kind === 'carrier' ? 60 : 28) * this.scale) this.collide(enemy);
    }
    this.updateBolts(dt);
    this.enemies = this.enemies.filter(enemy => enemy.x > -9999);
    void now;
  }

  private updateBolts(dt: number): void {
    for (const bolt of this.bolts) {
      bolt.px = bolt.x;
      bolt.py = bolt.y;
      const dx = bolt.target.x - bolt.x;
      const dy = bolt.target.y - bolt.y;
      const distance = Math.hypot(dx, dy);
      const step = bolt.speed * dt;
      if (distance <= step + 6 || bolt.target.x <= -9999) {
        this.land(bolt);
        bolt.speed = 0;
      } else {
        bolt.x += (dx / distance) * step;
        bolt.y += (dy / distance) * step;
      }
    }
    this.bolts = this.bolts.filter(bolt => bolt.speed > 0);
  }

  private land(bolt: Bolt): void {
    const enemy = bolt.target;
    if (enemy.x <= -9999) return;
    enemy.landed++;
    enemy.flash = 1;
    const push = enemy.kind === 'carrier' ? 2 : 9;
    enemy.y -= push * this.scale;
    enemy.vy *= 0.6;
    this.ctx.fx.burst(enemy.x, enemy.y, 6, [PALETTE.amber, PALETTE.accent, '#fff'], 220, { life: 0.3, spread: 1.6, direction: Math.atan2(bolt.y - bolt.py, bolt.x - bolt.px) + Math.PI });
    this.ctx.audio.hit();
    if (enemy.doomed && enemy.landed >= enemy.word.length) this.explode(enemy, true);
  }

  private explode(enemy: Enemy, scored: boolean): void {
    const fx = this.ctx.fx;
    const size = enemy.kind === 'carrier' ? 2.6 : enemy.kind === 'heavy' ? 1.6 : enemy.kind === 'mini' ? 0.7 : 1;
    fx.burst(enemy.x, enemy.y, Math.round(26 * size), [PALETTE.accent, PALETTE.amber, '#fff2d6', PALETTE.red], 320 * Math.sqrt(size), { life: 0.9 });
    fx.burst(enemy.x, enemy.y, Math.round(10 * size), [PALETTE.steel, '#5b6270'], 180, { kind: 'shard', gravity: 160, drag: 1.2, size: 3.2, life: 1.2 });
    fx.burst(enemy.x, enemy.y, Math.round(8 * size), ['#fff'], 90, { kind: 'dot', life: 0.4, size: 3 });
    fx.ring(enemy.x, enemy.y, 70 * size * this.scale, PALETTE.amber, 3);
    fx.shake(3 + size * 3, 0.22);
    this.ctx.audio.kill(size);
    if (scored) {
      const mult = comboMultiplier(this.ctx.stats.combo);
      const bonus = enemy.kind === 'carrier' ? 3 : enemy.kind === 'heavy' ? 1.5 : 1;
      const points = Math.round(enemy.word.length * 15 * mult * bonus);
      this.score += points;
      this.kills++;
      fx.float(enemy.x, enemy.y - 18, `+${points}`, mult > 1 ? PALETTE.amber : PALETTE.text, 15 * this.scale + 2);
    }
    if (this.target === enemy) this.target = null;
    enemy.x = -10000;
  }

  private collide(enemy: Enemy): void {
    if (enemy.x <= -9999) return;
    this.explode(enemy, false);
    this.shields--;
    this.ctx.stats.combo = 0;
    this.shipFlash = 1;
    this.ctx.fx.shake(14, 0.45);
    this.ctx.fx.ring(this.shipX, this.shipY, 120 * this.scale, PALETTE.red, 4);
    this.ctx.audio.damage();
    if (this.shields <= 0) {
      this.ctx.fx.burst(this.shipX, this.shipY, 60, [PALETTE.accent, PALETTE.teal, '#fff'], 380, { life: 1.3 });
      this.deathTimer = 1.4;
      this.target = null;
      this.ctx.audio.over();
    }
  }

  private fire(enemy: Enemy, now: number): void {
    this.ctx.stats.hit(now);
    this.score += Math.round(10 * comboMultiplier(this.ctx.stats.combo));
    this.shipRecoil = 6;
    const nose = 26 * this.scale;
    const x = this.shipX + Math.cos(this.shipAngle) * nose;
    const y = this.shipY + Math.sin(this.shipAngle) * nose;
    this.bolts.push({ x, y, px: x, py: y, target: enemy, speed: 1500 * Math.max(0.8, this.scale) });
    this.ctx.fx.burst(x, y, 3, [PALETTE.amber], 120, { life: 0.15, spread: 0.8, direction: this.shipAngle });
    this.ctx.audio.shot(this.ctx.stats.combo);
  }

  type(char: string, now: number): void {
    if (this.over || this.shields <= 0) return;
    const letter = char.toLowerCase();
    if (this.target) {
      const target = this.target;
      if (target.word[target.typed] === letter) {
        target.typed++;
        if (target.typed >= target.word.length) { target.doomed = true; this.target = null; }
        this.fire(target, now);
      } else this.reject();
      return;
    }
    const candidates = this.enemies.filter(enemy => !enemy.doomed && enemy.x > -9999 && enemy.y > -20 * this.scale && enemy.word[0] === letter);
    if (candidates.length === 0) { this.reject(); return; }
    candidates.sort((a, b) => Math.hypot(this.shipX - a.x, this.shipY - a.y) - Math.hypot(this.shipX - b.x, this.shipY - b.y));
    const target = candidates[0];
    this.target = target;
    target.typed = 1;
    if (target.word.length === 1) { target.doomed = true; this.target = null; }
    this.fire(target, now);
  }

  private reject(): void {
    this.ctx.stats.miss();
    this.shipFlash = 0.8;
    this.ctx.audio.miss();
    this.ctx.fx.burst(this.shipX, this.shipY - 20 * this.scale, 4, [PALETTE.red], 90, { life: 0.25 });
  }

  /** EMP: clears every small ship on screen. One charge, one more every five waves. */
  enter(): void {
    if (this.over || this.emp <= 0 || this.shields <= 0) return;
    const victims = this.enemies.filter(enemy => enemy.kind !== 'carrier' && enemy.x > -9999 && enemy.y > 0);
    if (victims.length === 0) return;
    this.emp--;
    this.ctx.fx.ring(this.shipX, this.shipY, Math.max(this.width, this.height), PALETTE.teal, 6);
    this.ctx.fx.shake(10, 0.4);
    for (const enemy of victims) this.explode(enemy, false);
    this.target = this.target && this.target.x > -9999 ? this.target : null;
  }

  demoKey(): string | null {
    if (this.target) return this.target.word[this.target.typed] ?? null;
    const ready = this.enemies.filter(enemy => !enemy.doomed && enemy.x > -9999 && enemy.y > this.height * (this.ctx.demo ? 0.3 : 0.05));
    if (ready.length === 0) return null;
    ready.sort((a, b) => b.y - a.y);
    return ready[0].word[0];
  }

  hud(): GameHud {
    return {
      score: this.score,
      items: [
        { label: 'Wave', value: String(this.wave) },
        { label: 'EMP (Enter)', value: String(this.emp) },
      ],
      danger: 1 - this.shields / this.maxShields,
      dangerLabel: `Shields ${Math.max(0, this.shields)}/${this.maxShields}`,
    };
  }

  resultLine(): string { return `Reached wave ${this.wave} · ${this.kills} ships destroyed`; }

  render(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this;
    const s = this.scale;
    // Sky
    this.sky.draw(ctx, w, h);
    const warp = this.waveState === 'intro' && !this.ctx.reduced;
    for (const star of this.stars) {
      const alpha = 0.25 + star.z * 0.6;
      ctx.fillStyle = `rgba(242,237,228,${alpha})`;
      const size = star.z * 1.6;
      const length = warp ? star.z * 18 : size;
      ctx.fillRect(star.x * w, star.y * h, size, length);
    }
    // Perspective floor
    ctx.save();
    ctx.strokeStyle = 'rgba(63,224,208,0.07)';
    ctx.lineWidth = 1;
    const horizon = h * 0.78;
    for (let index = -8; index <= 8; index++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + index * 18, horizon);
      ctx.lineTo(w / 2 + index * w * 0.16, h);
      ctx.stroke();
    }
    const offset = (this.time * 0.6) % 1;
    for (let index = 0; index < 6; index++) {
      const t = (index + offset) / 6;
      const y = horizon + (h - horizon) * t * t;
      ctx.globalAlpha = t;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();

    const shake = this.ctx.fx.offset();
    ctx.save();
    ctx.translate(shake.x, shake.y);

    // Danger vignette
    const closest = this.enemies.reduce((min, enemy) => enemy.x > -9999 ? Math.min(min, Math.hypot(enemy.x - this.shipX, enemy.y - this.shipY)) : min, Infinity);
    const danger = clamp(1 - closest / (h * 0.32), 0, 1);
    if (danger > 0) {
      // Slow, low-alpha pulse (about 1 Hz); steady when motion is reduced.
      const pulse = this.ctx.reduced ? 1 : 0.5 + 0.5 * Math.sin(this.time * 6);
      ctx.save();
      ctx.globalAlpha = 0.16 * danger * (0.6 + pulse * 0.4);
      this.vignette.draw(ctx, w + 40, h + 40, -20, -20);
      ctx.restore();
    }

    for (const enemy of this.enemies) if (enemy.x > -9999) this.drawEnemy(ctx, enemy);
    // Bolts
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const bolt of this.bolts) {
      const dx = bolt.target.x - bolt.x;
      const dy = bolt.target.y - bolt.y;
      const distance = Math.hypot(dx, dy) || 1;
      const tail = 26 * s;
      ctx.strokeStyle = PALETTE.amber;
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.moveTo(bolt.x - (dx / distance) * tail, bolt.y - (dy / distance) * tail);
      ctx.lineTo(bolt.x, bolt.y);
      ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(bolt.x, bolt.y, 2.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Labels on top of ships, target last
    for (const enemy of this.enemies) if (enemy.x > -9999 && enemy !== this.target) this.drawLabel(ctx, enemy, false);
    if (this.target && this.target.x > -9999) this.drawLabel(ctx, this.target, true);
    if (this.shields > 0) this.drawShip(ctx);
    this.ctx.fx.render(ctx);
    ctx.restore();

    if (this.waveState === 'intro' && this.shields > 0) {
      const t = 1 - this.waveTimer / 1.8;
      const alpha = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `700 ${Math.round(46 * s)}px ${DISPLAY}`;
      ctx.fillText(this.wave % 5 === 0 ? `Wave ${this.wave} · Carrier` : `Wave ${this.wave}`, w / 2, h * 0.4);
      ctx.font = `500 ${Math.round(14 * s + 2)}px ${MONO}`;
      ctx.fillStyle = PALETTE.dim;
      ctx.fillText(`${this.waveSize()} ships incoming`, w / 2, h * 0.4 + 30 * s);
      ctx.restore();
    }
  }

  private drawShip(ctx: CanvasRenderingContext2D): void {
    const s = this.scale;
    const desired = this.target ? Math.atan2(this.target.y - this.shipY, this.target.x - this.shipX) : -Math.PI / 2;
    let delta = desired - this.shipAngle;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;
    this.shipAngle += delta * 0.35;
    ctx.save();
    ctx.translate(this.shipX, this.shipY);
    // Shield arcs
    for (let index = 0; index < this.maxShields; index++) {
      const span = (Math.PI * 0.9) / this.maxShields;
      const start = -Math.PI / 2 - Math.PI * 0.45 + index * span + 0.04;
      ctx.strokeStyle = index < this.shields ? 'rgba(63,224,208,0.55)' : 'rgba(255,92,92,0.18)';
      ctx.lineWidth = 2.5 * s;
      ctx.beginPath();
      ctx.arc(0, 0, 44 * s, start, start + span - 0.08);
      ctx.stroke();
    }
    ctx.rotate(this.shipAngle + Math.PI / 2);
    ctx.translate(0, this.shipRecoil * s * 0.6);
    // Engine flame
    const flame = 10 + Math.sin(this.time * 40) * 3;
    const flameGradient = ctx.createLinearGradient(0, 10 * s, 0, (14 + flame) * s);
    flameGradient.addColorStop(0, 'rgba(63,224,208,0.95)');
    flameGradient.addColorStop(1, 'rgba(63,224,208,0)');
    ctx.fillStyle = flameGradient;
    ctx.beginPath();
    ctx.moveTo(-5 * s, 10 * s);
    ctx.lineTo(0, (16 + flame) * s);
    ctx.lineTo(5 * s, 10 * s);
    ctx.fill();
    // Sparrow hull: swept wings, forked tail
    ctx.beginPath();
    ctx.moveTo(0, -26 * s);
    ctx.quadraticCurveTo(6 * s, -12 * s, 8 * s, -4 * s);
    ctx.lineTo(28 * s, 6 * s);
    ctx.lineTo(9 * s, 7 * s);
    ctx.lineTo(7 * s, 14 * s);
    ctx.lineTo(0, 9 * s);
    ctx.lineTo(-7 * s, 14 * s);
    ctx.lineTo(-9 * s, 7 * s);
    ctx.lineTo(-28 * s, 6 * s);
    ctx.lineTo(-8 * s, -4 * s);
    ctx.quadraticCurveTo(-6 * s, -12 * s, 0, -26 * s);
    ctx.closePath();
    ctx.fillStyle = this.shipFlash > 0 ? `rgba(255,92,92,${0.35 + this.shipFlash * 0.5})` : '#1B1D22';
    ctx.fill();
    ctx.lineWidth = 1.8 * s;
    ctx.strokeStyle = PALETTE.accent;
    ctx.stroke();
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.moveTo(0, -16 * s);
    ctx.lineTo(3 * s, -6 * s);
    ctx.lineTo(-3 * s, -6 * s);
    ctx.fill();
    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, enemy: Enemy): void {
    const s = this.scale;
    const size = (enemy.kind === 'carrier' ? 38 : enemy.kind === 'heavy' ? 17 : enemy.kind === 'mini' ? 8 : 12) * s;
    const angle = Math.atan2(enemy.vy, enemy.vx) - Math.PI / 2;
    const targeted = enemy === this.target;
    ctx.save();
    ctx.translate(enemy.x, enemy.y);
    ctx.rotate(angle);
    ctx.lineWidth = (enemy.kind === 'carrier' ? 2.2 : 1.6) * s;
    ctx.strokeStyle = enemy.flash > 0 ? '#fff' : targeted || enemy.doomed ? PALETTE.accent : PALETTE.steel;
    ctx.fillStyle = enemy.flash > 0 ? `rgba(255,255,255,${enemy.flash * 0.6})` : '#15171C';
    ctx.beginPath();
    if (enemy.kind === 'drone') {
      ctx.moveTo(0, size * 1.2);
      ctx.lineTo(size, -size * 0.2);
      ctx.lineTo(size * 0.45, -size * 0.8);
      ctx.lineTo(0, -size * 0.35);
      ctx.lineTo(-size * 0.45, -size * 0.8);
      ctx.lineTo(-size, -size * 0.2);
    } else if (enemy.kind === 'mini') {
      ctx.moveTo(0, size * 1.3);
      ctx.lineTo(size, -size * 0.7);
      ctx.lineTo(-size, -size * 0.7);
    } else if (enemy.kind === 'heavy') {
      for (let index = 0; index < 6; index++) {
        const a = (index / 6) * Math.PI * 2 + Math.PI / 6;
        const r = index % 3 === 1 ? size * 1.25 : size;
        if (index === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
    } else {
      ctx.moveTo(0, size * 0.9);
      ctx.lineTo(size * 1.5, size * 0.2);
      ctx.lineTo(size * 1.7, -size * 0.5);
      ctx.lineTo(size * 0.6, -size * 0.8);
      ctx.lineTo(0, -size * 0.55);
      ctx.lineTo(-size * 0.6, -size * 0.8);
      ctx.lineTo(-size * 1.7, -size * 0.5);
      ctx.lineTo(-size * 1.5, size * 0.2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Core light
    const core = enemy.kind === 'carrier' ? 7 : enemy.kind === 'heavy' ? 4.5 : 2.6;
    ctx.fillStyle = targeted ? PALETTE.accent : 'rgba(255,92,92,0.9)';
    ctx.beginPath();
    ctx.arc(0, enemy.kind === 'drone' ? size * 0.15 : 0, core * s, 0, Math.PI * 2);
    ctx.fill();
    if (enemy.kind === 'carrier') {
      ctx.fillStyle = 'rgba(255,193,94,0.7)';
      for (let index = -3; index <= 3; index++) ctx.fillRect(index * size * 0.4 - 1.5, size * 0.25, 3, 3);
    }
    ctx.restore();
  }

  private drawLabel(ctx: CanvasRenderingContext2D, enemy: Enemy, targeted: boolean): void {
    const s = this.scale;
    const fontSize = Math.round((enemy.kind === 'carrier' ? 19 : 16) * s + 2);
    ctx.font = `600 ${fontSize}px ${MONO}`;
    const remaining = enemy.word.slice(enemy.typed);
    if (remaining.length === 0) return;
    const typed = enemy.word.slice(0, enemy.typed);
    const typedWidth = targeted ? ctx.measureText(typed).width : 0;
    const restWidth = ctx.measureText(remaining).width;
    const total = typedWidth + restWidth;
    const padX = 7 * s;
    const offsetY = (enemy.kind === 'carrier' ? 50 : enemy.kind === 'heavy' ? 30 : 22) * s;
    const x = clamp(enemy.x - total / 2, 6, this.width - total - 6);
    const y = enemy.y + offsetY;
    roundRect(ctx, x - padX, y - fontSize * 0.85, total + padX * 2, fontSize * 1.35, 4);
    ctx.fillStyle = targeted ? 'rgba(20,14,8,0.94)' : 'rgba(11,12,14,0.82)';
    ctx.fill();
    ctx.lineWidth = targeted ? 1.5 : 1;
    ctx.strokeStyle = targeted ? PALETTE.accent : 'rgba(242,237,228,0.12)';
    ctx.stroke();
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    if (targeted && typed) {
      ctx.fillStyle = 'rgba(56,189,248,0.55)';
      ctx.fillText(typed, x, y + fontSize * 0.3);
    }
    ctx.fillStyle = targeted ? '#FFFFFF' : enemy.doomed ? PALETTE.dim : PALETTE.text;
    ctx.fillText(remaining, x + typedWidth, y + fontSize * 0.3);
    if (targeted) {
      ctx.fillStyle = PALETTE.accent;
      const charWidth = ctx.measureText(remaining[0]).width;
      ctx.fillRect(x + typedWidth, y + fontSize * 0.42, charWidth, 2);
    }
  }
}
