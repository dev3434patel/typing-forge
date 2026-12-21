import type { IndicLayout } from '@/domain/indic/types';

const ROWS: readonly (readonly [string, string])[][] = [
  [['Backquote', '`'], ['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'], ['Minus', '-'], ['Equal', '=']],
  [['KeyQ', 'Q'], ['KeyW', 'W'], ['KeyE', 'E'], ['KeyR', 'R'], ['KeyT', 'T'], ['KeyY', 'Y'], ['KeyU', 'U'], ['KeyI', 'I'], ['KeyO', 'O'], ['KeyP', 'P'], ['BracketLeft', '['], ['BracketRight', ']'], ['Backslash', '\\']],
  [['KeyA', 'A'], ['KeyS', 'S'], ['KeyD', 'D'], ['KeyF', 'F'], ['KeyG', 'G'], ['KeyH', 'H'], ['KeyJ', 'J'], ['KeyK', 'K'], ['KeyL', 'L'], ['Semicolon', ';'], ['Quote', "'"]],
  [['KeyZ', 'Z'], ['KeyX', 'X'], ['KeyC', 'C'], ['KeyV', 'V'], ['KeyB', 'B'], ['KeyN', 'N'], ['KeyM', 'M'], ['Comma', ','], ['Period', '.'], ['Slash', '/']],
];

/** Dependent marks render on a dotted circle so they are visible on their own. */
function visible(output: string | undefined): string {
  if (!output) return '';
  const first = output.codePointAt(0) ?? 0;
  const combining = /\p{M}/u.test(String.fromCodePoint(first));
  return combining ? `\u25CC${output}` : output;
}

/** Static keyboard chart for a layout: shifted character on top, unshifted below. */
export function LayoutChart({ layout, fontStack }: { layout: IndicLayout; fontStack: string }) {
  return (
    <figure className="panel overflow-x-auto p-4">
      <figcaption className="mb-3 text-sm text-muted-foreground">
        {layout.name} keyboard. Top: with Shift. Bottom: without Shift. Small letter: the key on an English keyboard.
      </figcaption>
      <div className="min-w-[640px] space-y-1.5" lang={layout.language} style={{ fontFamily: fontStack }}>
        {ROWS.map((row, rowIndex) => (
          <div key={rowIndex} className="flex gap-1.5" style={{ paddingLeft: `${rowIndex * 1.1}rem` }}>
            {row.map(([code, label]) => {
              const normal = layout.keymap[code];
              const shifted = layout.keymap[`Shift+${code}`];
              return (
                <div key={code} className="relative flex h-14 w-11 flex-col items-center justify-center rounded-md border border-border bg-background text-base leading-tight">
                  <span className="absolute left-1 top-0.5 font-mono text-[10px] text-muted-foreground">{label}</span>
                  <span className="text-muted-foreground">{visible(shifted)}</span>
                  <span className="font-medium">{visible(normal)}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </figure>
  );
}
