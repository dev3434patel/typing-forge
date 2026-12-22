import type { IndicLayout } from '@/domain/indic/types';
import type { KeyStat } from '@/domain/indic/analysis';
import { fingerFor, heatLevel, KEY_ROWS, latinLabel, ROW_LEAD, ROW_OFFSET } from './keyboard-model';

interface Props {
  layout: IndicLayout;
  /** Highlighted keys (key specs such as "Shift+KeyF"), e.g. the next key in a lesson. */
  next?: readonly string[];
  heat?: Readonly<Record<string, KeyStat>>;
  showAltGr?: boolean;
  compact?: boolean;
  /** Colour the bottom edge of each key by the finger that presses it. */
  fingers?: boolean;
  label: string;
  fontStack: string;
}

/** A US physical keyboard drawn with the chosen layout's characters (charts, lesson guide, error heatmap). */
export function KeyboardView({ layout, next = [], heat, showAltGr = false, compact = false, fingers = false, label, fontStack }: Props) {
  const wantsShift = next.some((spec) => spec.startsWith('Shift+'));
  const nextCodes = new Set(next.map((spec) => spec.split('+').at(-1)));
  const heatByCode = new Map<string, KeyStat>();
  if (heat) {
    for (const [spec, stat] of Object.entries(heat)) {
      const code = spec.split('+').at(-1)!;
      const known = heatByCode.get(code) ?? { needed: 0, errors: 0 };
      heatByCode.set(code, { needed: known.needed + stat.needed, errors: known.errors + stat.errors });
    }
  }
  return (
    <div className={`hk-keyboard${compact ? ' hk-keyboard-compact' : ''}`} role="img" aria-label={label} data-fingers={fingers || undefined} style={{ fontFamily: fontStack }}>
      {KEY_ROWS.map((row, rowIndex) => (
        <div className="hk-row" key={rowIndex} style={{ paddingInlineStart: `calc(var(--hk-unit) * ${ROW_OFFSET[rowIndex]})` }}>
          {rowIndex > 0 && !compact ? <span className="hk-lead" aria-hidden="true">{ROW_LEAD[rowIndex]}</span> : null}
          {row.map((code) => {
            const normal = layout.keymap[code];
            const shifted = layout.keymap[`Shift+${code}`];
            const altgr = showAltGr ? layout.keymap[`AltGr+${code}`] : undefined;
            const level = heatLevel(heatByCode.get(code));
            const isNext = nextCodes.has(code);
            return (
              <span
                key={code}
                className="hk-key"
                data-finger={fingerFor(code)}
                data-next={isNext || undefined}
                data-heat={level || undefined}
                aria-hidden="true"
              >
                <span className="hk-latin">{latinLabel(code)}</span>
                <span className="hk-shift">{shifted ?? ''}</span>
                <span className="hk-normal">{normal ?? ''}</span>
                {altgr ? <span className="hk-altgr">{altgr}</span> : null}
              </span>
            );
          })}
        </div>
      ))}
      <div className="hk-row hk-row-space">
        <span className="hk-key hk-shift-key" data-next={wantsShift || undefined} aria-hidden="true">Shift</span>
        <span className="hk-key hk-space" data-next={nextCodes.has('Space') || undefined} data-finger="thumb" aria-hidden="true">Space</span>
        <span className="hk-key hk-shift-key" data-next={wantsShift || undefined} aria-hidden="true">Shift</span>
      </div>
    </div>
  );
}
