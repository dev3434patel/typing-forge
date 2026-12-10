import { MONO, PALETTE, clamp, roundRect } from './fx';

/**
 * A single line of text that scrolls past a fixed caret. Wrong keys don't
 * advance; the current letter flashes red instead.
 */
export class TextTape {
  index = 0;
  private offset = 0;
  private errorFlash = 0;
  private hitFlash = 0;

  constructor(public text: string) {}

  get current(): string | undefined { return this.text[this.index]; }
  get done(): boolean { return this.index >= this.text.length; }

  append(more: string): void { this.text += more; }

  type(char: string): boolean {
    if (this.done) return false;
    if (char === this.text[this.index]) {
      this.index++;
      this.hitFlash = 1;
      return true;
    }
    this.errorFlash = 1;
    return false;
  }

  update(dt: number): void {
    this.errorFlash = Math.max(0, this.errorFlash - dt * 4);
    this.hitFlash = Math.max(0, this.hitFlash - dt * 8);
  }

  render(ctx: CanvasRenderingContext2D, width: number, y: number, scale: number, options: { caretRatio?: number; accent?: string } = {}): void {
    const fontSize = Math.round(clamp(24 * scale + 4, 18, 32));
    ctx.save();
    ctx.font = `500 ${fontSize}px ${MONO}`;
    const charWidth = ctx.measureText('m').width;
    const caretX = width * (options.caretRatio ?? 0.36);
    const target = this.index * charWidth;
    this.offset += (target - this.offset) * 0.35;
    if (Math.abs(target - this.offset) < 0.3) this.offset = target;
    const height = fontSize * 2;
    // Band
    const band = ctx.createLinearGradient(0, y - height / 2, 0, y + height / 2);
    band.addColorStop(0, 'rgba(11,12,14,0.78)');
    band.addColorStop(1, 'rgba(11,12,14,0.92)');
    ctx.fillStyle = band;
    ctx.fillRect(0, y - height / 2, width, height);
    ctx.fillStyle = 'rgba(242,237,228,0.08)';
    ctx.fillRect(0, y - height / 2, width, 1);
    ctx.fillRect(0, y + height / 2 - 1, width, 1);
    const first = Math.max(0, Math.floor((this.offset - caretX) / charWidth) - 1);
    const last = Math.min(this.text.length, Math.ceil((this.offset + width - caretX) / charWidth) + 1);
    const baseline = y + fontSize * 0.34;
    // Current letter box
    const currentX = caretX + this.index * charWidth - this.offset;
    if (!this.done) {
      roundRect(ctx, currentX - 2, y - fontSize * 0.72, charWidth + 4, fontSize * 1.44, 3);
      ctx.fillStyle = this.errorFlash > 0 ? `rgba(255,92,92,${0.25 + this.errorFlash * 0.4})` : 'rgba(255,138,42,0.16)';
      ctx.fill();
    }
    for (let index = first; index < last; index++) {
      const char = this.text[index];
      const x = caretX + index * charWidth - this.offset;
      if (index < this.index) {
        const fade = clamp(1 - (caretX - x) / (caretX * 0.95), 0.08, 0.6);
        ctx.fillStyle = `rgba(63,224,208,${fade})`;
      } else if (index === this.index) {
        ctx.fillStyle = this.errorFlash > 0 ? PALETTE.red : '#FFFFFF';
      } else {
        const fade = clamp(1 - (x - caretX) / (width - caretX), 0.25, 0.92);
        ctx.fillStyle = `rgba(242,237,228,${fade})`;
      }
      if (char === ' ') {
        if (index === this.index) {
          ctx.fillRect(x + charWidth * 0.2, baseline + 2, charWidth * 0.6, 2);
        }
        continue;
      }
      ctx.fillText(char, x, baseline);
    }
    // Caret
    ctx.fillStyle = options.accent ?? PALETTE.orange;
    ctx.fillRect(currentX, y + fontSize * 0.62, charWidth, 2.5);
    // Edge fades
    const fadeLeft = ctx.createLinearGradient(0, 0, 60, 0);
    fadeLeft.addColorStop(0, 'rgba(11,12,14,1)');
    fadeLeft.addColorStop(1, 'rgba(11,12,14,0)');
    ctx.fillStyle = fadeLeft;
    ctx.fillRect(0, y - height / 2 + 1, 60, height - 2);
    const fadeRight = ctx.createLinearGradient(width - 60, 0, width, 0);
    fadeRight.addColorStop(0, 'rgba(11,12,14,0)');
    fadeRight.addColorStop(1, 'rgba(11,12,14,1)');
    ctx.fillStyle = fadeRight;
    ctx.fillRect(width - 60, y - height / 2 + 1, 60, height - 2);
    ctx.restore();
  }
}
