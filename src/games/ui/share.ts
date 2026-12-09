import { formatAccuracyDisplay, formatWpmDisplay } from '@/domain/metrics/canonical';
import type { GameEvidence } from '../engine/types';
import { gameDefinition } from '../modes/catalog';
import { GAME_THEME_TOKENS, NEUTRAL_SWATCHES } from '../theme/tokens';

export function downloadJson(value: unknown, name: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** No target text, account handle, email or seed is placed on the share card. */
export async function shareArcadeCard(evidence: GameEvidence): Promise<void> {
  await document.fonts.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Image export is unavailable');

  const theme = GAME_THEME_TOKENS[evidence.gameId];
  const metrics = evidence.session.metrics;
  const allCorrect = metrics.insertionAttempts > 0 && metrics.incorrectAttempts === 0;
  const accLabel = formatAccuracyDisplay(metrics.inputAccuracy, { allCorrect });
  const wpmLabel = formatWpmDisplay(metrics.wpm, evidence.session.elapsedMs);

  context.fillStyle = theme.worldBgHex;
  context.fillRect(0, 0, 1200, 630);
  context.strokeStyle = NEUTRAL_SWATCHES.step2.hex;
  context.lineWidth = 2;
  context.strokeRect(36, 36, 1128, 558);

  context.fillStyle = NEUTRAL_SWATCHES.step4.hex;
  context.font = '700 40px "Chakra Petch", sans-serif';
  context.fillText('SparowType', 72, 102);

  context.font = '600 48px "Chakra Petch", sans-serif';
  context.fillText(gameDefinition(evidence.gameId)!.name, 72, 198);

  context.font = '600 22px Inter, sans-serif';
  context.fillStyle = theme.accentHex;
  context.fillText('VECTOR INSTRUMENT · CANONICAL TYPING TELEMETRY', 72, 246);

  context.fillStyle = NEUTRAL_SWATCHES.step4.hex;
  context.font = '700 76px "JetBrains Mono Variable", monospace';
  context.fillText(`${wpmLabel} WPM · ${evidence.score.toLocaleString()} PTS`, 72, 372);

  context.font = '500 30px Inter, sans-serif';
  context.fillText(
    `${accLabel} keystroke accuracy · ${evidence.completedWords} words`,
    72,
    444,
  );

  context.font = '400 22px Inter, sans-serif';
  context.fillStyle = NEUTRAL_SWATCHES.step3.hex;
  context.fillText(
    `${evidence.difficulty} · ${evidence.variant} · ${new Date(evidence.session.finishedAtWall).toISOString().slice(0, 10)}`,
    72,
    532,
  );

  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (value) => (value ? resolve(value) : reject(new Error('Image export failed'))),
      'image/png',
    ),
  );
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `sparowtype-${evidence.gameId}-local.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
