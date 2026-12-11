import { comboMultiplier } from '../core/metrics';
import { DISPLAY, MONO, PALETTE, clamp, roundRect } from '../core/fx';
import { pickWord } from '../core/words';
import { Backdrop } from '../core/backdrop';
import type { GameContext, GameHud, SkillGame } from './types';

const HEAT_PEAK = 0.24;

/**
 * Word Stack: word blocks drop into columns and pile up. Type any visible
 * word to shatter its block. A column that reaches the top ends the run.
 */
interface Block {
  id: number;
  word: string;
  col: number;
  y: number;
  vy: number;
  landed: boolean;
  squash: number;
  flash: number;
}

const SETTINGS = {
  easy: { speed: 0.75, spawn: 1.25 },
  normal: { speed: 1, spawn: 1 },
  hard: { speed: 1.3, spawn: 0.8 },
} as const;

export class WordStack implements SkillGame {
  readonly id = 'word-stack' as const;
  score = 0;
  over = false;
  private width = 800;
  private height = 600;
  private scale = 1;
  private background = new Backdrop((ctx, w, h) => {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#08090B');
    bg.addColorStop(1, '#16110C');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
  });
  private heat = new Backdrop((ctx, w, h) => {
    const heat = ctx.createRadialGradient(w / 2, h + 40, 20, w / 2, h + 40, h * 0.7);
    heat.addColorStop(0, `rgba(56,189,248,${HEAT_PEAK})`);
    heat.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = heat;
    ctx.fillRect(0, 0, w, h);
  });
  private columns = 5;
  private stacks: Block[][] = [];
  private falling: Block[] = [];
  private buffer = '';
  private nextId = 1;
  private spawnTimer = 0.2;
  private cleared = 0;
  private time = 0;
  private endTimer = 0;
  private settings: (typeof SETTINGS)[keyof typeof SETTINGS];
  private recent = new Set<string>();
  private bufferShake = 0;
  /** The first few blocks arrive quickly so the board is never empty for long. */
  private opening = 3;

  constructor(private ctx: GameContext) {
    this.settings = SETTINGS[(ctx.variant as keyof typeof SETTINGS)] ?? SETTINGS.normal;
    this.resize(ctx.width, ctx.height);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scale = clamp(Math.min(width / 900, height / 700), 0.62, 1.2);
    const columns = width < 520 ? 4 : 5;
    if (columns !== this.columns || this.stacks.length === 0) {
      const all = [...this.stacks.flat(), ...this.falling];
      this.columns = columns;
      this.stacks = Array.from({ length: columns }, () => []);
      this.falling = [];
      for (const block of all) {
        block.col = Math.min(block.col, columns - 1);
        if (block.landed) this.stacks[block.col].push(block);
        else this.falling.push(block);
      }
    }
  }

  private get level() { return 1 + Math.floor(this.cleared / 8); }
  private get blockHeight() { return Math.round(40 * this.scale); }
  private get floorY() { return this.height - 18 * this.scale; }
  private get topY() { return 64 * this.scale; }
  private get maxRows() { return Math.max(5, Math.floor((this.floorY - this.topY) / this.blockHeight)); }
  private get board() {
    const width = Math.min(this.width - 24, 760 * Math.max(this.scale, 0.9));
    return { x: (this.width - width) / 2, width, col: width / this.columns };
  }

  private rowY(row: number) { return this.floorY - (row + 1) * this.blockHeight; }

  private visible(): Block[] { return [...this.stacks.flat(), ...this.falling.filter(block => block.y > -this.blockHeight * 0.5)]; }

  private spawn(): void {
    const busy = new Set(this.falling.map(block => block.col));
    const free = Array.from({ length: this.columns }, (_, index) => index).filter(index => !busy.has(index));
    if (free.length === 0) return;
    const col = free[Math.floor(this.ctx.rng() * free.length)];
    const words = [...this.stacks.flat(), ...this.falling].map(block => block.word);
    const level = this.level;
    let word = '';
    for (let attempt = 0; attempt < 12; attempt++) {
      word = pickWord(this.ctx.rng, { minLength: Math.min(5, 3 + Math.floor(level / 4)), maxLength: Math.min(10, 5 + Math.floor(level / 2)), focus: this.ctx.focus, focusBias: 0.4, recent: this.recent });
      if (!words.some(other => other.startsWith(word) || word.startsWith(other))) break;
    }
    this.recent.add(word);
    if (this.recent.size > 30) this.recent.delete(this.recent.values().next().value as string);
    this.falling.push({ id: this.nextId++, word, col, y: -this.blockHeight, vy: 0, landed: false, squash: 0, flash: 0 });
  }

  update(dt: number): void {
    this.time += dt;
    this.ctx.fx.update(dt);
    this.bufferShake = Math.max(0, this.bufferShake - dt * 5);
    if (this.over) return;
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.over = true;
      return;
    }
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawn();
      if (this.opening > 0) { this.opening--; this.spawnTimer = 0.45; }
      else this.spawnTimer = Math.max(0.7, 1.9 - this.level * 0.1) * this.settings.spawn * (0.8 + this.ctx.rng() * 0.4);
    }
    const fall = (62 + this.level * 7) * this.settings.speed * (this.height / 720);
    for (const block of this.falling) {
      block.y += fall * dt;
      const top = this.rowY(this.stacks[block.col].length);
      if (block.y >= top) {
        block.y = top;
        block.landed = true;
        block.squash = 1;
        this.stacks[block.col].push(block);
        const board = this.board;
        const cx = board.x + board.col * (block.col + 0.5);
        this.ctx.fx.burst(cx, top + this.blockHeight, 8, ['rgba(163,155,142,0.8)'], 90, { kind: 'dot', life: 0.4, gravity: -30, spread: Math.PI, direction: -Math.PI / 2, size: 2 });
        this.ctx.fx.shake(1.5, 0.1);
        if (this.stacks[block.col].length >= this.maxRows) this.lose();
      }
    }
    this.falling = this.falling.filter(block => !block.landed);
    for (const stack of this.stacks) {
      stack.forEach((block, row) => {
        const target = this.rowY(row);
        block.squash = Math.max(0, block.squash - dt * 4);
        block.flash = Math.max(0, block.flash - dt * 3);
        if (block.y < target) {
          block.vy += 1800 * dt;
          block.y = Math.min(target, block.y + block.vy * dt);
          if (block.y >= target) { block.vy = 0; block.squash = 0.6; }
        } else block.y = target;
      });
    }
  }

  private lose(): void {
    this.endTimer = 1.3;
    this.ctx.audio.over();
    this.ctx.fx.shake(12, 0.5);
    for (const block of this.stacks.flat()) block.flash = 1;
  }

  type(char: string, now: number): void {
    if (this.over || this.endTimer > 0) return;
    const next = this.buffer + char.toLowerCase();
    const candidates = this.visible().filter(block => block.word.startsWith(next));
    if (candidates.length === 0) {
      this.ctx.stats.miss();
      this.ctx.audio.miss();
      this.bufferShake = 1;
      return;
    }
    this.ctx.stats.hit(now);
    this.buffer = next;
    this.ctx.audio.shot(this.ctx.stats.combo);
    const done = candidates.find(block => block.word === next);
    if (done) this.destroy(done);
  }

  backspace(): void { this.buffer = this.buffer.slice(0, -1); }
  enter(): void { this.buffer = ''; }

  private destroy(block: Block): void {
    const board = this.board;
    const cx = board.x + board.col * (block.col + 0.5);
    const cy = block.y + this.blockHeight / 2;
    const color = this.colorFor(block.word);
    const fx = this.ctx.fx;
    fx.burst(cx, cy, 22, [color, '#fff2d6', PALETTE.amber], 260, { kind: 'shard', gravity: 520, drag: 0.8, size: 4, life: 1.1 });
    fx.burst(cx, cy, 16, [PALETTE.accent, PALETTE.amber], 200, { life: 0.8, gravity: -60 });
    fx.ring(cx, cy, 60 * this.scale, color, 2);
    fx.shake(2.5, 0.15);
    this.ctx.audio.shatter();
    const stack = this.stacks[block.col];
    const row = stack.indexOf(block);
    const lowBonus = row >= 0 ? 1 + (stack.length - 1 - row) * 0.15 : 1;
    if (row >= 0) stack.splice(row, 1);
    else this.falling = this.falling.filter(other => other !== block);
    const mult = comboMultiplier(this.ctx.stats.combo);
    const points = Math.round(block.word.length * 12 * mult * lowBonus);
    this.score += points;
    this.cleared++;
    fx.float(cx, cy - 10, `+${points}`, mult > 1 ? PALETTE.amber : PALETTE.text, 15 * this.scale + 2);
    this.buffer = '';
  }

  demoKey(): string | null {
    const visible = this.visible();
    const match = visible.find(block => block.word.startsWith(this.buffer));
    if (!match) return null;
    if (this.buffer === '') {
      // The preview bot waits for a few blocks to land so the stack is visible.
      const pool = this.ctx.demo ? this.stacks.flat().filter(() => this.stacks.flat().length > 4) : visible;
      const ranked = [...pool].sort((a, b) => b.y - a.y);
      return ranked[0]?.word[0] ?? null;
    }
    return match.word[this.buffer.length] ?? null;
  }

  hud(): GameHud {
    const tallest = Math.max(0, ...this.stacks.map(stack => stack.length));
    return {
      score: this.score,
      items: [
        { label: 'Level', value: String(this.level) },
        { label: 'Cleared', value: String(this.cleared) },
      ],
      danger: tallest / this.maxRows,
      dangerLabel: `Stack ${tallest}/${this.maxRows}`,
    };
  }

  resultLine(): string { return `Cleared ${this.cleared} blocks · level ${this.level}`; }

  private colorFor(word: string): string {
    return word.length >= 8 ? PALETTE.accent : word.length >= 6 ? PALETTE.amber : word.length >= 4 ? PALETTE.teal : PALETTE.steel;
  }

  render(ctx: CanvasRenderingContext2D): void {
    const { width: w, height: h } = this;
    const s = this.scale;
    this.background.draw(ctx, w, h);
    // The heat glow breathes: its cached layer is scaled by globalAlpha (0.16 to 0.24 of full).
    ctx.save();
    ctx.globalAlpha = (0.2 + 0.04 * Math.sin(this.time * 2)) / HEAT_PEAK;
    this.heat.draw(ctx, w, h);
    ctx.restore();
    const shake = this.ctx.fx.offset();
    ctx.save();
    ctx.translate(shake.x, shake.y);
    const board = this.board;
    // Column rails
    for (let index = 0; index <= this.columns; index++) {
      const x = board.x + index * board.col;
      ctx.fillStyle = 'rgba(242,237,228,0.05)';
      ctx.fillRect(x - 0.5, this.topY - 10, 1, this.floorY - this.topY + 10);
    }
    // Danger line
    const dangerY = this.rowY(this.maxRows - 2);
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = 'rgba(255,92,92,0.35)';
    ctx.beginPath();
    ctx.moveTo(board.x, dangerY);
    ctx.lineTo(board.x + board.width, dangerY);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,92,92,0.06)';
    ctx.fillRect(board.x, this.topY - 10, board.width, dangerY - this.topY + 10);
    // Floor
    ctx.fillStyle = '#24201B';
    ctx.fillRect(board.x - 8, this.floorY, board.width + 16, 4);
    ctx.fillStyle = 'rgba(56,189,248,0.45)';
    ctx.fillRect(board.x - 8, this.floorY, board.width + 16, 1);
    for (const stack of this.stacks) for (const block of stack) this.drawBlock(ctx, block);
    for (const block of this.falling) this.drawBlock(ctx, block);
    this.ctx.fx.render(ctx);
    ctx.restore();
    // Typing buffer
    const fontSize = Math.round(22 * s + 2);
    ctx.font = `600 ${fontSize}px ${MONO}`;
    const text = this.buffer || ' ';
    const textWidth = Math.max(ctx.measureText(text).width, 60 * s);
    const bx = w / 2 - textWidth / 2 + Math.sin(this.time * 70) * this.bufferShake * 6;
    const by = 30 * s;
    roundRect(ctx, bx - 14 * s, by - fontSize * 0.8, textWidth + 28 * s, fontSize * 1.4, 6);
    ctx.fillStyle = 'rgba(11,12,14,0.9)';
    ctx.fill();
    ctx.strokeStyle = this.bufferShake > 0 ? PALETTE.red : 'rgba(56,189,248,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.textAlign = 'left';
    ctx.fillText(this.buffer, bx, by + fontSize * 0.32);
    const caretX = bx + ctx.measureText(this.buffer).width + 2;
    if (Math.floor(this.time * 2.5) % 2 === 0) ctx.fillRect(caretX, by - fontSize * 0.5, 2, fontSize * 0.95);
    if (this.endTimer > 0) {
      ctx.fillStyle = 'rgba(11,12,14,0.55)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = PALETTE.red;
      ctx.textAlign = 'center';
      ctx.font = `700 ${Math.round(44 * s)}px ${DISPLAY}`;
      ctx.fillText('Stack overflow', w / 2, h * 0.45);
    }
  }

  private drawBlock(ctx: CanvasRenderingContext2D, block: Block): void {
    const board = this.board;
    const s = this.scale;
    const pad = 5 * s;
    const squash = block.squash * 0.12;
    const bw = (board.col - pad * 2) * (1 + squash * 0.5);
    const bh = (this.blockHeight - 4) * (1 - squash);
    const x = board.x + board.col * block.col + (board.col - bw) / 2;
    const y = block.y + (this.blockHeight - 4 - bh) + 2;
    const color = this.colorFor(block.word);
    const matched = this.buffer && block.word.startsWith(this.buffer);
    roundRect(ctx, x, y, bw, bh, 4);
    const fill = ctx.createLinearGradient(0, y, 0, y + bh);
    fill.addColorStop(0, block.flash > 0 ? '#3a1d1d' : '#1F2127');
    fill.addColorStop(1, block.flash > 0 ? '#2a1414' : '#15171B');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = matched ? 1.8 : 1;
    ctx.strokeStyle = matched ? PALETTE.accent : 'rgba(242,237,228,0.1)';
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 3, 3, bh - 6);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 4, y + 1, bw - 8, 1);
    const fontSize = Math.round(Math.min(17 * s + 2, (bw - 16) / (block.word.length * 0.62)));
    ctx.font = `600 ${fontSize}px ${MONO}`;
    ctx.textAlign = 'left';
    const total = ctx.measureText(block.word).width;
    const tx = x + (bw - total) / 2 + 2;
    const ty = y + bh / 2 + fontSize * 0.34;
    if (matched) {
      ctx.fillStyle = PALETTE.accent;
      ctx.fillText(this.buffer, tx, ty);
      ctx.fillStyle = '#fff';
      ctx.fillText(block.word.slice(this.buffer.length), tx + ctx.measureText(this.buffer).width, ty);
    } else {
      ctx.fillStyle = block.landed ? PALETTE.text : '#D9D3C8';
      ctx.fillText(block.word, tx, ty);
    }
  }
}
