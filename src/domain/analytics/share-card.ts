import { drawLogo, groundOf, type LogoContext } from '../brand/logo';
import type { privateShareProjection } from './dashboard';

export type ShareCardContext = LogoContext & Pick<CanvasRenderingContext2D, 'fillRect'>;
export const SHARE_CARD_SIZE = { width: 1200, height: 630 } as const;
const metric = (value: number | null, digits = 0) => value === null ? '—' : value.toFixed(digits);

/** Fixed privacy-preserving paint contract, testable without browser storage. */
export function renderShareCard(context: ShareCardContext, projection: ReturnType<typeof privateShareProjection>, color: (name: string, fallback: string) => string) {
  context.fillStyle = color('background', '#F4F6FA');
  context.fillRect(0, 0, 1200, 630);
  drawLogo(context, 70, 85, 30, groundOf(color('background', '#F4F6FA')));
  context.fillStyle = color('secondary', '#474F5E'); context.font = '20px "Inter Variable", sans-serif';
  context.fillText(`${projection.mode} · ${projection.metrics.durationSeconds.toFixed(1)}s · personal practice`, 70, 150);
  context.fillStyle = color('text', '#141824'); context.font = '600 140px "JetBrains Mono Variable", monospace';
  context.fillText(metric(projection.metrics.wpm), 65, 340);
  context.font = '24px "Inter Variable", sans-serif'; context.fillStyle = color('muted', '#565E6E'); context.fillText('words per minute', 75, 390);
  context.fillStyle = color('accent', '#283895'); context.font = '500 72px "JetBrains Mono Variable", monospace';
  context.fillText(`${metric(projection.metrics.inputAccuracy, 1)}%`, 700, 300);
  context.fillStyle = color('muted', '#565E6E'); context.font = '24px "Inter Variable", sans-serif'; context.fillText('input accuracy', 705, 355);
  context.fillStyle = color('border', '#DFE3EB'); context.fillRect(70, 475, 1060, 1);
  context.fillStyle = color('muted', '#565E6E'); context.font = '18px "Inter Variable", sans-serif';
  context.fillText('Personal practice · no private text included', 70, 530);
}
