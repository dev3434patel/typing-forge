/**
 * Caches a static full-scene layer (gradients, glows) in an offscreen canvas.
 *
 * Filling the whole canvas with a linear or radial gradient every frame is one
 * of the most expensive 2D canvas operations, especially when Chrome draws the
 * canvas in software (no GPU raster, which is common on laptops and remote
 * sessions). The layer is painted once per size and pixel ratio, then copied
 * with a single drawImage each frame.
 */
export class Backdrop {
  private layer: HTMLCanvasElement | OffscreenCanvas | null = null;
  private key = '';

  constructor(private paint: (ctx: CanvasRenderingContext2D, width: number, height: number) => void) {}

  draw(ctx: CanvasRenderingContext2D, width: number, height: number, x = 0, y = 0, extra = ''): void {
    const ratio = (typeof ctx.getTransform === 'function' ? ctx.getTransform().a : 1) || 1;
    const key = `${width}x${height}@${ratio}:${extra}`;
    if (key !== this.key || !this.layer) {
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const pixelHeight = Math.max(1, Math.round(height * ratio));
      const layer = createLayer(pixelWidth, pixelHeight);
      const layerCtx = layer?.getContext('2d') as CanvasRenderingContext2D | null;
      if (!layer || !layerCtx) {
        // No offscreen canvas: paint directly, as before.
        ctx.save();
        ctx.translate(x, y);
        this.paint(ctx, width, height);
        ctx.restore();
        return;
      }
      layerCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
      this.paint(layerCtx, width, height);
      this.layer = layer;
      this.key = key;
    }
    ctx.drawImage(this.layer as CanvasImageSource, x, y, width, height);
  }
}

function createLayer(width: number, height: number): HTMLCanvasElement | OffscreenCanvas | null {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
