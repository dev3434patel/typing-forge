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
export const SPARROW_VIEW_BOX = '8.3 1.56 79.4 92.88';
export const SPARROW_WINGS = path(WINGS);
export const SPARROW_BODY = path(BODY);

/**
 * The name in the letters of the SparowTech logo, drawn as shapes, so no font has to load.
 * 1000 units are one font size, the baseline is at 975 and the line is 1250 high.
 */
export const NAME_FIRST =
  'M36 742l141 -14q12 71 51 104q39 34 105 34q70 0 105-30q36-29 36-69q0-25-15-43q-15-18-52-31q-26-9-116-31q-116-29-163-71q-66-59-66-144q0-55 31-103q31-47 89-72q59-25 141-25q135 0 203 59q68 59 72 158l-145 6q-9-55-40-79q-30-24-91-24q-63 0-99 25q-23 17-23 45q0 25 22 43q27 23 132 48q106 25 156 52q51 26 80 72q28 47 28 115q0 61-34 115q-34 53-97 80q-62 26-155 26q-136 0-209-63q-73-63-87-183zM735 456h128v77q25-39 67-64q43-24 94-24q91 0 154 71q63 70 63 197q0 130-64 202q-63 72-154 72q-43 0-77-17q-35-17-74-59v261h-137zM871 707q0 87 34 129q35 42 85 42q48 0 79-38q32-39 32-126q0-82-33-121q-32-40-81-40q-50 0-83 39q-33 39-33 115zM1452 615l-124 -23q21-75 72-111q51-36 152-36q92 0 137 21q45 22 63 56q19 33 19 122l-2 161q0 68 7 100q6 33 24 70h-135q-6-14-14-41q-3-12-5-16q-35 35-75 52q-40 17-85 17q-80 0-126-44q-47-43-47-110q0-44 21-78q21-34 59-53q38-18 109-32q97-18 134-33v-14q0-40-20-56q-19-17-74-17q-36 0-57 14q-20 15-33 51zM1636 726q-27 9-84 21q-57 12-74 24q-27 19-27 48q0 29 21 50q22 21 55 21q37 0 71-24q25-19 32-46q6-17 6-67zM2037 975h-137v-519h127v74q33-52 59-69q26-16 60-16q46 0 90 26l-43 119q-34-22-64-22q-29 0-49 16q-20 16-31 57q-12 42-12 174zM2263 708q0-68 34-132q34-64 95-98q62-33 138-33q118 0 193 76q75 77 75 193q0 118-76 195q-76 78-191 78q-71 0-136-33q-64-32-98-94q-34-62-34-152zM2404 716q0 77 36 118q37 41 91 41q53 0 90-41q36-41 36-119q0-76-36-117q-37-41-90-41q-54 0-91 41q-36 41-36 118zM3002 975l-164 -519h134l97 340l89 -340h133l86 340l99 -340h135l-166 519h-132l-89 -333l-88 333z';
export const NAME_SECOND = {
  Typing: { width: 6889, path: 'M3846 975v-595h-213v-121h569v121h-212v595zM4230 456h146l124 369l121 -369h142l-183 499l-33 91q-18 45-34 69q-17 24-38 39q-21 15-52 23q-31 8-70 8q-40 0-78-8l-12 -107q32 6 58 6q48 0 71-28q23-28 35-72zM4847 456h128v77q25-39 67-64q43-24 94-24q91 0 154 71q63 70 63 197q0 130-64 202q-63 72-154 72q-43 0-77-17q-35-17-74-59v261h-137zM4983 707q0 87 34 129q35 42 85 42q48 0 79-38q32-39 32-126q0-82-33-121q-32-40-81-40q-50 0-83 39q-33 39-33 115zM5462 386v-127h137v127zM5462 975v-519h137v519zM6211 975h-137v-265q0-84-9-108q-9-25-28-39q-20-13-48-13q-36 0-64 19q-28 20-39 52q-10 32-10 119v235h-138v-519h128v77q68-88 171-88q45 0 83 16q37 16 57 42q19 25 27 57q7 33 7 93zM6338 1009l156 19q4 28 18 38q20 14 62 14q54 0 80-16q19-10 28-34q6-17 6-63v-76q-61 84-155 84q-105 0-166-88q-47-70-47-174q0-131 62-199q63-69 156-69q96 0 159 84v-73h128v466q0 92-15 137q-15 45-42 71q-28 26-73 41q-46 14-116 14q-132 0-187-45q-55-45-55-114q0-7 1-17zM6460 705q0 83 32 121q32 38 79 38q50 0 85-39q35-39 35-117q0-80-34-119q-33-39-84-39q-49 0-81 38q-32 38-32 117z' },
  Type: { width: 5946, path: 'M3846 975v-595h-213v-121h569v121h-212v595zM4230 456h146l124 369l121 -369h142l-183 499l-33 91q-18 45-34 69q-17 24-38 39q-21 15-52 23q-31 8-70 8q-40 0-78-8l-12 -107q32 6 58 6q48 0 71-28q23-28 35-72zM4847 456h128v77q25-39 67-64q43-24 94-24q91 0 154 71q63 70 63 197q0 130-64 202q-63 72-154 72q-43 0-77-17q-35-17-74-59v261h-137zM4983 707q0 87 34 129q35 42 85 42q48 0 79-38q32-39 32-126q0-82-33-121q-32-40-81-40q-50 0-83 39q-33 39-33 115zM5762 810l137 23q-27 75-84 114q-57 40-142 40q-135 0-200-89q-51-70-51-178q0-129 67-202q67-73 170-73q116 0 183 76q67 77 64 234h-344q2 61 33 95q32 34 79 34q33 0 55-17q22-18 33-57zM5770 671q-2-59-31-90q-29-31-71-31q-45 0-75 32q-29 33-28 89z' },
} as const;
/** Where each letter of "SparowType" ends, for the opening film that types it. */
export const TYPED_WIDTHS = [0, 667, 1278, 1834, 2223, 2834, 3612, 4223, 4779, 5390, 5946] as const;

export type LogoContext = Pick<CanvasRenderingContext2D, 'fillStyle' | 'font' | 'beginPath' | 'moveTo' | 'lineTo' | 'quadraticCurveTo' | 'closePath' | 'fill' | 'fillText'>;

/** Adds one of the shapes above to the path of a canvas. They use M, and the relative l, h, v, q and z. */
function trace(context: LogoContext, d: string, left: number, top: number, scale: number) {
  let x = 0, y = 0;
  const at = (px: number, py: number) => [left + px * scale, top + py * scale] as const;
  for (const [, letter, rest] of d.matchAll(/([Mlhvqz])([^Mlhvqz]*)/g)) {
    const n = (rest.match(/-?\d+/g) ?? []).map(Number);
    if (letter === 'z') { context.closePath(); continue; }
    if (letter === 'M') { [x, y] = n; context.moveTo(...at(x, y)); continue; }
    if (letter === 'q') { context.quadraticCurveTo(...at(x + n[0], y + n[1]), ...at(x + n[2], y + n[3])); x += n[2]; y += n[3]; continue; }
    if (letter !== 'v') x += n[0];
    if (letter !== 'h') y += n[letter === 'v' ? 0 : 1];
    context.lineTo(...at(x, y));
  }
}

/** Draws the logo on a canvas, in the proportions of the SparowTech logo. x is its left end and y the baseline of the name. On a dark ground "Sparow" is white. */
export function drawLogo(context: LogoContext, x: number, y: number, size: number, ground: 'light' | 'dark') {
  const first = ground === 'dark' ? '#FFFFFF' : LOGO_DARK_BLUE;
  const scale = (2.278 * size) / 92.88;
  for (const [shapes, color] of [[WINGS, LOGO_LIGHT_BLUE], [BODY, first]] as const) {
    context.fillStyle = color;
    context.beginPath();
    for (const points of shapes) {
      for (let index = 0; index < points.length; index += 2) {
        const left = x + (points[index] - 8.3) * scale;
        const top = y - 1.4 * size + (points[index + 1] - 1.56) * scale;
        if (index === 0) context.moveTo(left, top);
        else context.lineTo(left, top);
      }
      context.closePath();
    }
    context.fill();
  }
  for (const [shape, color] of [[NAME_SECOND.Typing.path, LOGO_LIGHT_BLUE], [NAME_FIRST, first]] as const) {
    context.fillStyle = color;
    context.beginPath();
    trace(context, shape, x + 2.14 * size, y - 0.975 * size, size / 1000);
    context.fill();
  }
}

/** Tells which logo a ground needs. Anything but a hex colour counts as dark, the ground of the plain image. */
export function groundOf(color: string): 'light' | 'dark' {
  const [, red, green, blue] = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color) ?? ['', '0', '0', '0'];
  return parseInt(red, 16) * 0.299 + parseInt(green, 16) * 0.587 + parseInt(blue, 16) * 0.114 > 140 ? 'light' : 'dark';
}
