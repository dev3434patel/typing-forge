import { afterEach, describe, expect, it, vi } from 'vitest';
import { Backdrop } from '../core/backdrop';

class FakeOffscreen {
  constructor(public width: number, public height: number) {}
  getContext() { return { setTransform: vi.fn() }; }
}

const target = (ratio = 2) => ({ getTransform: () => ({ a: ratio }), drawImage: vi.fn() }) as unknown as CanvasRenderingContext2D & { drawImage: ReturnType<typeof vi.fn> };

describe('Backdrop', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('paints a layer once per size and copies it every frame', () => {
    vi.stubGlobal('OffscreenCanvas', FakeOffscreen);
    const paint = vi.fn();
    const backdrop = new Backdrop(paint);
    const ctx = target();
    for (let frame = 0; frame < 5; frame++) backdrop.draw(ctx, 800, 600);
    expect(paint).toHaveBeenCalledTimes(1);
    expect(ctx.drawImage).toHaveBeenCalledTimes(5);
    const layer = ctx.drawImage.mock.calls[0][0] as FakeOffscreen;
    expect([layer.width, layer.height]).toEqual([1600, 1200]);
    backdrop.draw(ctx, 1024, 600);
    backdrop.draw(target(1), 1024, 600);
    expect(paint).toHaveBeenCalledTimes(3);
  });

  it('paints straight onto the scene when no offscreen canvas exists', () => {
    vi.stubGlobal('OffscreenCanvas', undefined);
    const paint = vi.fn();
    const ctx = { ...target(), save: vi.fn(), restore: vi.fn(), translate: vi.fn() } as unknown as CanvasRenderingContext2D;
    new Backdrop(paint).draw(ctx, 800, 600);
    expect(paint).toHaveBeenCalledWith(ctx, 800, 600);
  });
});
