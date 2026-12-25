/** The logo: the SparowTech sparrow, then "Sparow" and "Typing" in the company's two blues. */
export const LOGO_LIGHT_BLUE = '#2BAAE2';
export const LOGO_DARK_BLUE = '#283895';

/** Corner points in a 80 × 94 box that starts at 8, 1. The wings are light blue; the body takes the first word's colour. */
const WINGS = [
  [8.3, 5.24, 66.25, 44.55, 12.09, 44.58, 19.57, 32.8],
  [44.22, 25.14, 51.53, 21.49, 35.63, 1.56, 32.24, 16.21],
];
const BODY = [
  [48.32, 27.19, 71.3, 17.2, 87.7, 38.16, 77.28, 36.24, 70.81, 43.24],
  [9.8, 94.44, 31.73, 57.37, 32.19, 49.23, 65.39, 49.23, 49.7, 67.46, 32.31, 67.28],
];
const path = (shapes: number[][]) => shapes.map((points) => `M${points.join(' ')}Z`).join('');
export const SPARROW_VIEW_BOX = '8 1 80 94';
export const SPARROW_WINGS = path(WINGS);
export const SPARROW_BODY = path(BODY);

export type LogoContext = Pick<CanvasRenderingContext2D, 'fillStyle' | 'font' | 'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'fillText' | 'measureText'>;

/** Draws the logo on a canvas. x is its left end and y the baseline of the name. On a dark ground "Sparow" is white. */
export function drawLogo(context: LogoContext, x: number, y: number, size: number, ground: 'light' | 'dark') {
  const first = ground === 'dark' ? '#FFFFFF' : LOGO_DARK_BLUE;
  const scale = (1.3 * size) / 94;
  for (const [shapes, color] of [[WINGS, LOGO_LIGHT_BLUE], [BODY, first]] as const) {
    context.fillStyle = color;
    context.beginPath();
    for (const points of shapes) {
      for (let index = 0; index < points.length; index += 2) {
        const left = x + (points[index] - 8) * scale;
        const top = y - size + (points[index + 1] - 1) * scale;
        if (index === 0) context.moveTo(left, top);
        else context.lineTo(left, top);
      }
      context.closePath();
    }
    context.fill();
  }
  context.font = `700 ${size}px "Chakra Petch", system-ui, sans-serif`;
  const name = x + 1.4 * size;
  context.fillStyle = first;
  context.fillText('Sparow', name, y);
  const width = context.measureText('Sparow').width;
  context.fillStyle = LOGO_LIGHT_BLUE;
  context.fillText('Typing', name + width, y);
}

/** Tells which logo a ground needs. Anything but a hex colour counts as dark, the ground of the plain image. */
export function groundOf(color: string): 'light' | 'dark' {
  const [, red, green, blue] = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color) ?? ['', '0', '0', '0'];
  return parseInt(red, 16) * 0.299 + parseInt(green, 16) * 0.587 + parseInt(blue, 16) * 0.114 > 140 ? 'light' : 'dark';
}
