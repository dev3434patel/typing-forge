import { describe, expect, it } from 'vitest';
import { drawLogo, groundOf, type LogoContext } from './logo';

/** What reaches the canvas: each filled shape with its colour and the places it covers. */
function record(ground: 'light' | 'dark') {
  const fills: Array<{ color: string; points: number[][] }> = [];
  let points: number[][] = [];
  const context = {
    fillStyle: '', font: '', beginPath() { points = []; }, closePath() {}, fillText() { throw new Error('The logo needs no font.'); },
    moveTo: (x: number, y: number) => points.push([x, y]), lineTo: (x: number, y: number) => points.push([x, y]),
    quadraticCurveTo: (_cx: number, _cy: number, x: number, y: number) => points.push([x, y]),
    fill() { fills.push({ color: this.fillStyle, points }); },
  };
  drawLogo(context as unknown as LogoContext, 70, 90, 34, ground);
  return fills;
}
const span = (points: number[][], axis: 0 | 1) => [Math.min(...points.map((p) => p[axis])), Math.max(...points.map((p) => p[axis]))];

describe('logo on a canvas', () => {
  it('draws the sparrow in front of the name in the two company blues', () => {
    const [wings, body, typing, sparow] = record('light');
    expect([wings, body, typing, sparow].map(({ color }) => color)).toEqual(['#2BAAE2', '#283895', '#2BAAE2', '#283895']);
    expect(span(wings.points, 0)[0]).toBeGreaterThanOrEqual(70);
    expect(span(body.points, 0)[1]).toBeLessThan(span(sparow.points, 0)[0]);
    expect(span(sparow.points, 0)[1]).toBeLessThan(span(typing.points, 0)[0] + 1);
  });
  it('stands the name on the line it is given and closes every letter', () => {
    const [, , typing, sparow] = record('light');
    // Capitals of Arial Bold are 0.73 of the font size high with their overshoot; p, y and g go 0.21 below the line.
    expect(span(sparow.points, 1)[0]).toBeCloseTo(90 - 0.728 * 34, 0);
    expect(span(sparow.points, 1)[1]).toBeCloseTo(90 + 0.21 * 34, 0);
    expect(span(typing.points, 0)[1]).toBeCloseTo(70 + (2.14 + 6.889) * 34, -1);
  });
  it('turns the dark blue white on a dark ground', () => {
    expect(record('dark').map(({ color }) => color)).toEqual(['#2BAAE2', '#FFFFFF', '#2BAAE2', '#FFFFFF']);
  });
  it('reads the ground from the theme colour', () => {
    expect(groundOf('#F6F7FA')).toBe('light');
    expect(groundOf('#0B0C0E')).toBe('dark');
    expect(groundOf('')).toBe('dark');
  });
});
