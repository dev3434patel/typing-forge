import { DISPLAY, MONO, PALETTE, clamp, roundRect } from '../core/fx';
import { TextTape } from '../core/tape';
import { Backdrop } from '../core/backdrop';
import { wordStream } from '../core/words';
import type { GameContext, GameHud, SkillGame } from './types';

/**
 * Ghost Sprint: a timed sprint against the ghost of your best run and two
 * pace bots. Only correct letters move you. The clock starts on your first key.
 */
interface Racer { name: string; color: string; chars: number; ghost: boolean; you: boolean; wpm: number }

const TICK = 0.25;

export class GhostSprint implements SkillGame {
  readonly id = 'ghost-sprint' as const;
  over = false;
  private width = 800;
  private height = 600;
  private scale = 1;
  private background = new Backdrop((ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#08090B');
    bg.addColorStop(1, '#101217');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  });
  private tape: TextTape;
  private duration: number;
  private elapsed = 0;
  private started = false;
  private time = 0;
  private samples: number[] = [];
  private sampleTimer = 0;
  private racers: Racer[];
  private you: Racer;
  private ghost: Racer | null;
  private camera = 0;
  private finishFlash = 0;
  private endTimer = 0;
  private speedTrail = 0;

  constructor(private ctx: GameContext) {
    this.duration = ctx.variant === '60' ? 60 : 30;
    this.tape = new TextTape(wordStream(ctx.rng, 140, ctx.focus, 8));
    this.resize(ctx.width, ctx.height);
    const bestWpm = ctx.best?.wpm ?? 0;
    const base = bestWpm > 0 ? bestWpm : 40;
    this.you = { name: 'You', color: PALETTE.orange, chars: 0, ghost: false, you: true, wpm: 0 };
    this.ghost = ctx.best?.timeline?.length ? { name: `Best · ${bestWpm} wpm`, color: PALETTE.teal, chars: 0, ghost: true, you: false, wpm: bestWpm } : null;
    const pacer = Math.max(20, Math.round(base * 0.88));
    const rival = Math.round(base * 1.1 + 3);
    this.racers = [
      this.you,
      ...(this.ghost ? [this.ghost] : []),
      { name: `Pacer · ${pacer} wpm`, color: PALETTE.steel, chars: 0, ghost: false, you: false, wpm: pacer },
      { name: `Rival · ${rival} wpm`, color: '#C9A7FF', chars: 0, ghost: false, you: false, wpm: rival },
    ];
  }

  /** Sprint WPM uses the sprint clock, like a timed typing test. */
  finalWpm(): number {
    return this.elapsed < 1 ? 0 : Math.round((Math.max(0, this.you.chars - 1) / this.elapsed) * 12);
  }

  get score(): number {
    const accuracy = this.ctx.stats.accuracy();
    return Math.round(this.finalWpm() * accuracy * accuracy * 10);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scale = clamp(Math.min(width / 900, height / 700), 0.6, 1.25);
  }

  private get charPx() { return 11 * this.scale; }

  update(dt: number): void {
    this.time += dt;
    this.ctx.fx.update(dt);
    this.tape.update(dt);
    this.finishFlash = Math.max(0, this.finishFlash - dt * 1.5);
    if (this.over) return;
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.over = true;
      return;
    }
    if (!this.started) return;
    this.elapsed = Math.min(this.duration, this.elapsed + dt);
    this.sampleTimer += dt;
    while (this.sampleTimer >= TICK) {
      this.sampleTimer -= TICK;
      this.samples.push(this.you.chars);
    }
    for (const racer of this.racers) {
      if (racer.you) continue;
      if (racer.ghost && this.ctx.best?.timeline) racer.chars = this.ghostAt(this.ctx.best.timeline, this.elapsed);
      else {
        const rhythm = 1 + Math.sin(this.elapsed * 2.1 + racer.wpm) * 0.06;
        racer.chars += (racer.wpm * 5 / 60) * dt * rhythm;
      }
    }
    if (this.tape.index > this.tape.text.length - 200) this.tape.append(' ' + wordStream(this.ctx.rng, 60, this.ctx.focus, 8));
    if (this.elapsed >= this.duration) {
      this.samples.push(this.you.chars);
      this.endTimer = 1.2;
      this.finishFlash = 1;
      const place = this.place();
      this.ctx.audio[place === 1 ? 'best' : 'wave']();
    }
  }

  private ghostAt(timeline: number[], seconds: number): number {
    const position = seconds / TICK;
    const index = Math.floor(position);
    if (index >= timeline.length - 1) return timeline[timeline.length - 1] ?? 0;
    const from = index === 0 ? 0 : timeline[index - 1];
    const to = timeline[index];
    return from + (to - from) * (position - index);
  }

  private place(): number {
    return 1 + this.racers.filter(racer => !racer.you && racer.chars > this.you.chars).length;
  }

  type(char: string, now: number): void {
    if (this.over || this.endTimer > 0) return;
    this.started = true;
    if (this.tape.type(char)) {
      this.ctx.stats.hit(now);
      this.you.chars++;
      this.speedTrail = 1;
      this.ctx.audio.shot(Math.min(this.ctx.stats.combo, 12));
    } else {
      this.ctx.stats.miss();
      this.ctx.audio.miss();
    }
  }

  demoKey(): string | null { return this.tape.current ?? null; }
  timeline(): number[] { return this.samples; }

  hud(now: number): GameHud {
    const left = Math.max(0, this.duration - this.elapsed);
    const ghost = this.ghost;
    const gap = ghost ? Math.round(this.you.chars - ghost.chars) : null;
    void now;
    return {
      score: this.score,
      items: [
        { label: 'Time', value: this.started ? `${left.toFixed(1)} s` : `${this.duration} s` },
        { label: ghost ? 'vs best' : 'Place', value: ghost ? `${gap! >= 0 ? '+' : ''}${gap} chars` : `${this.place()} of ${this.racers.length}` },
      ],
      danger: this.started ? this.elapsed / this.duration : 0,
      dangerLabel: 'Time',
    };
  }

  resultLine(): string {
    const place = this.place();
    return `${place === 1 ? 'Won' : `Finished ${place} of ${this.racers.length}`} · ${this.you.chars} correct characters in ${this.duration} s`;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this;
    const s = this.scale;
    this.background.draw(ctx, w, h);
    const youX = w * 0.42;
    const leader = Math.max(...this.racers.map(racer => racer.chars));
    const targetCamera = this.you.chars * this.charPx;
    this.camera += (targetCamera - this.camera) * 0.15;
    this.speedTrail = Math.max(0, this.speedTrail - 0.04);
    const lanes = this.racers.length;
    const laneHeight = clamp((h * 0.4) / lanes, 44, 92);
    const tapeTop = h - 58 * s - 10 - 30;
    const trackTop = Math.max(70, Math.min(h * 0.4, tapeTop - 120) - (lanes * laneHeight) / 2);
    const trackBottom = trackTop + lanes * laneHeight;
    // Track
    ctx.fillStyle = '#121419';
    ctx.fillRect(0, trackTop - 12, w, trackBottom - trackTop + 24);
    ctx.fillStyle = 'rgba(255,138,42,0.5)';
    ctx.fillRect(0, trackTop - 12, w, 2);
    ctx.fillRect(0, trackBottom + 10, w, 2);
    ctx.save();
    ctx.setLineDash([18, 16]);
    ctx.lineDashOffset = this.camera % 34;
    ctx.strokeStyle = 'rgba(242,237,228,0.1)';
    for (let lane = 1; lane < lanes; lane++) {
      const y = trackTop + lane * laneHeight;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.restore();
    // Distance markers every 10 words (50 chars)
    const markerEvery = 50 * this.charPx;
    const first = Math.floor((this.camera - youX) / markerEvery);
    for (let marker = first; marker <= first + Math.ceil(w / markerEvery) + 1; marker++) {
      if (marker <= 0) continue;
      const x = youX + marker * markerEvery - this.camera;
      ctx.fillStyle = 'rgba(242,237,228,0.08)';
      ctx.fillRect(x, trackTop - 12, 2, trackBottom - trackTop + 24);
      ctx.fillStyle = PALETTE.dim;
      ctx.font = `500 ${Math.round(11 * s + 2)}px ${MONO}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${marker * 10} words`, x, trackTop - 20);
    }
    // Start line
    const startX = youX - this.camera;
    if (startX > -20) {
      for (let row = 0; row < (trackBottom - trackTop + 24) / 8; row++) {
        ctx.fillStyle = row % 2 ? '#F2EDE4' : '#2a2d33';
        ctx.fillRect(startX - 4, trackTop - 12 + row * 8, 4, 8);
        ctx.fillStyle = row % 2 ? '#2a2d33' : '#F2EDE4';
        ctx.fillRect(startX, trackTop - 12 + row * 8, 4, 8);
      }
    }
    this.racers.forEach((racer, lane) => {
      const x = youX + racer.chars * this.charPx - this.camera;
      const y = trackTop + lane * laneHeight + laneHeight / 2;
      this.drawRacer(ctx, racer, x, y, laneHeight);
    });
    // Lane names, pinned to the left edge
    this.racers.forEach((racer, lane) => {
      const y = trackTop + lane * laneHeight + laneHeight / 2;
      const leading = racer.chars === leader && this.started && racer.chars > 0;
      ctx.font = `${racer.you ? 700 : 500} ${Math.round(12 * s + 2)}px ${MONO}`;
      const label = racer.name + (leading ? ' \u25b2' : '');
      const width = ctx.measureText(label).width;
      roundRect(ctx, 8, y - 12, width + 16, 24, 3);
      ctx.fillStyle = 'rgba(11,12,14,0.85)';
      ctx.fill();
      ctx.fillStyle = racer.you ? PALETTE.text : racer.color;
      ctx.textAlign = 'left';
      ctx.fillText(label, 16, y + 4);
    });
    this.ctx.fx.render(ctx);
    if (this.finishFlash > 0) {
      ctx.fillStyle = `rgba(242,237,228,${this.finishFlash * 0.25})`;
      ctx.fillRect(0, 0, w, h);
    }
    // Big clock (only when there is room between the track and the text)
    const left = Math.max(0, this.duration - this.elapsed);
    const tapeTopRoom = h - 58 * s - 10 - 30 - (trackBottom + 12);
    if (tapeTopRoom > 90) {
    ctx.textAlign = 'center';
    ctx.fillStyle = left < 5 && this.started ? PALETTE.red : 'rgba(242,237,228,0.9)';
    ctx.font = `700 ${Math.round(54 * s)}px ${DISPLAY}`;
    const clockY = (trackBottom + 12 + tapeTop) / 2 + 14 * s;
    ctx.fillText(this.started ? left.toFixed(1) : String(this.duration), w / 2, clockY);
    ctx.font = `500 ${Math.round(12 * s + 2)}px ${MONO}`;
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText(this.started ? 'seconds left' : 'The clock starts on your first key', w / 2, clockY + 24 * s);
    }
    this.tape.render(ctx, w, h - 58 * s - 10, s);
    if (this.endTimer > 0) {
      const place = this.place();
      ctx.fillStyle = place === 1 ? PALETTE.amber : PALETTE.text;
      ctx.font = `700 ${Math.round(40 * s)}px ${DISPLAY}`;
      ctx.fillText(place === 1 ? 'First place' : `Place ${place}`, w / 2, trackTop - 40 * s);
    }
  }

  private drawRacer(ctx: CanvasRenderingContext2D, racer: Racer, x: number, y: number, laneHeight: number): void {
    const s = this.scale;
    const length = clamp(laneHeight * 1.15, 44, 100);
    const height = laneHeight * 0.5;
    // Motion lines
    if (racer.you && this.speedTrail > 0.1) {
      ctx.strokeStyle = `rgba(255,138,42,${0.35 * this.speedTrail})`;
      ctx.lineWidth = 2;
      for (let index = 0; index < 4; index++) {
        const offset = (index - 1.5) * height * 0.35;
        const tail = (30 + index * 12) * this.speedTrail * s;
        ctx.beginPath();
        ctx.moveTo(x - length - 6, y + offset);
        ctx.lineTo(x - length - 6 - tail, y + offset);
        ctx.stroke();
      }
    }
    ctx.save();
    ctx.globalAlpha = racer.ghost ? 0.55 : 1;
    roundRect(ctx, x - length, y - height / 2, length, height, height / 2);
    ctx.fillStyle = racer.you ? '#2A1A0C' : '#171A20';
    ctx.fill();
    if (racer.ghost) ctx.setLineDash([4, 3]);
    ctx.lineWidth = racer.you ? 2.2 : 1.5;
    ctx.strokeStyle = racer.color;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.arc(x - height * 0.55, y, height * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
