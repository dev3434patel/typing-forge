import type { CSSProperties } from 'react';
import type { GameId } from '../engine/types';
import { GAME_THEME_TOKENS, NEUTRAL_SWATCHES } from '../theme/tokens';

/**
 * §6.1, §6.2 & §10 — Bespoke Vector Instrument Thumbnail Scenes
 *
 * - Lightweight inline SVG: never loads `ArcadePlayer` or canvas simulation on `/arcade`.
 * - Uses each mode's exact `--arc-accent` (`GAME_THEME_TOKENS[game].accentHex`) over its deep
 *   world backdrop (`worldBgHex`) with matte `#131519` word plates and `1.5–2 px` vector geometry.
 * - Zero blurred blobs, zero multi-hue gradients, zero stock icons.
 */
export function GamePreview({ game, cover = false }: { game: GameId; cover?: boolean }) {
  const theme = GAME_THEME_TOKENS[game];
  const plateFill = NEUTRAL_SWATCHES.step1.hex;
  const ruleHex = NEUTRAL_SWATCHES.step2.hex;
  const inkHex = NEUTRAL_SWATCHES.step4.hex;
  const mutedHex = NEUTRAL_SWATCHES.step3.hex;

  return (
    <svg
      className={`arcade-preview preview-${game}`}
      viewBox="0 0 480 240"
      preserveAspectRatio={cover ? 'xMidYMid slice' : undefined}
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={
        {
          '--arc-accent': theme.accentHex,
          '--arc-world-bg': theme.worldBgHex,
        } as CSSProperties
      }
    >
      <rect width="480" height="240" fill={theme.worldBgHex} />
      <path d="M0 28H480M0 212H480" stroke={ruleHex} strokeWidth="1" />

      {game === 'word-invaders' && (
        <>
          {/* Tilted perspective horizon grid + perimeter rule */}
          <path
            d="M36 196H444M82 212l74-58M398 212l-74-58M172 212l34-58M308 212l-34-58M240 212v-58"
            stroke="currentColor"
            strokeOpacity="0.22"
            strokeWidth="1.2"
          />
          <path d="M24 184H456" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="4 4" />
          {/* Unlocked descending drifter & weaver */}
          <g transform="translate(116 68)" opacity="0.72">
            <path d="M0-24L14-12H-14Z" stroke="currentColor" strokeWidth="1.6" />
            <rect x="-44" y="-8" width="88" height="30" rx="4" fill={plateFill} stroke={ruleHex} />
            <text y="12" fill={inkHex}>orbit</text>
          </g>
          <g transform="translate(362 76)" opacity="0.72">
            <path d="M-16-14L0-24L16-14L8-10H-8Z" stroke="currentColor" strokeWidth="1.6" />
            <rect x="-44" y="-8" width="88" height="30" rx="4" fill={plateFill} stroke={ruleHex} />
            <text y="12" fill={inkHex}>flare</text>
          </g>
          {/* Locked primary target + 4-corner reticle + beam */}
          <path d="M240 168V136" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3" />
          <g transform="translate(240 112)">
            <path d="M0-30L18-16L10-12H-10L-18-16Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.8" />
            <rect x="-54" y="-10" width="108" height="32" rx="4" fill={plateFill} stroke="currentColor" strokeWidth="1.5" />
            <path
              d="M-58-6v-8h8M50-14h8v8M-58 18v8h8M50 26h8v-8"
              stroke="currentColor"
              strokeWidth="1.5"
            />
            <text y="11" fill={inkHex}>vector</text>
            <path d="M-6 17H8" stroke="#FFFFFF" strokeWidth="2" />
          </g>
          {/* Interceptor turret */}
          <path
            d="M240 170L256 198L244 193L240 198L236 193L224 198Z"
            fill={plateFill}
            stroke="currentColor"
            strokeWidth="1.8"
          />
        </>
      )}

      {game === 'ghost-gp' && (
        <>
          {/* 3 horizontal sector lanes + finish line */}
          {[58, 102, 146].map((y, idx) => (
            <g key={y}>
              <path d={`M64 ${y}H424`} stroke={ruleHex} strokeWidth="1.2" strokeDasharray="6 6" />
              <text x="38" y={y + 4} className="preview-caption" fill={idx === 0 ? theme.accentHex : mutedHex}>
                {['YOU', 'PB', 'BOT'][idx]}
              </text>
            </g>
          ))}
          <path d="M428 42V162M434 42V162" stroke={inkHex} strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="4 4" />
          {/* Vector race chassis */}
          {[
            { x: 294, y: 58, primary: true },
            { x: 248, y: 102, primary: false },
            { x: 204, y: 146, primary: false },
          ].map(({ x, y, primary }) => (
            <g key={y} transform={`translate(${x} ${y})`} opacity={primary ? 1 : 0.65}>
              <path d={`M${64 - x} 0H-22`} stroke="currentColor" strokeWidth={primary ? '2' : '1.2'} strokeOpacity={primary ? '0.85' : '0.35'} />
              <path
                d="M-18-8H10L20 0L10 8H-18L-13 0Z"
                fill={plateFill}
                stroke={primary ? 'currentColor' : inkHex}
                strokeWidth="1.8"
              />
            </g>
          ))}
          {/* Passage plate */}
          <rect x="86" y="172" width="308" height="32" rx="4" fill={plateFill} stroke="currentColor" strokeWidth="1.4" />
          <text x="240" y="193" fill={inkHex}>steady lines carry speed</text>
        </>
      )}

      {game === 'daily-gauntlet' && (
        <>
          {/* 6-node UTC stage rail */}
          <path d="M72 96H272" stroke="currentColor" strokeWidth="2" />
          <path d="M272 96H408" stroke={ruleHex} strokeWidth="1.5" strokeDasharray="5 5" />
          {[72, 139, 206, 272, 340, 408].map((x, idx) => (
            <g key={x}>
              <circle
                cx={x}
                cy="96"
                r={idx === 3 ? '9' : '5'}
                fill={idx < 3 ? 'currentColor' : plateFill}
                stroke={idx <= 3 ? 'currentColor' : mutedHex}
                strokeWidth="1.8"
              />
              {idx === 3 && <circle cx={x} cy="96" r="3" fill="currentColor" />}
            </g>
          ))}
          <text x="106" y="72" className="preview-caption" fill={mutedHex}>STG 1 ACC</text>
          <text x="272" y="72" className="preview-caption" fill={theme.accentHex}>STG 2 SPD</text>
          <text x="392" y="72" className="preview-caption" fill={mutedHex}>STG 3 SURV</text>
          <rect x="114" y="138" width="252" height="38" rx="4" fill={plateFill} stroke="currentColor" strokeWidth="1.5" />
          <text x="240" y="162" fill={inkHex}>clear harbor signal</text>
        </>
      )}

      {game === 'rhythm-typing' && (
        <>
          {/* Mandatory visual beat staves + concentric beat ring */}
          <path d="M44 152H436" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.2" />
          {[96, 144, 192, 288, 336, 384].map((x, idx) => (
            <path
              key={x}
              d={`M${x} ${idx === 2 || idx === 3 ? 132 : 140}V${idx === 2 || idx === 3 ? 172 : 164}`}
              stroke={idx === 2 || idx === 3 ? 'currentColor' : mutedHex}
              strokeOpacity={idx === 2 || idx === 3 ? '0.8' : '0.4'}
              strokeWidth="1.8"
            />
          ))}
          <circle cx="240" cy="152" r="28" fill={plateFill} stroke="currentColor" strokeWidth="1.8" />
          <circle cx="240" cy="152" r="18" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.2" />
          <circle cx="240" cy="152" r="5" fill="currentColor" />
          <path d="M240 102V120" stroke="currentColor" strokeWidth="1.6" />
          <rect x="182" y="62" width="116" height="36" rx="4" fill={plateFill} stroke="currentColor" strokeWidth="1.5" />
          <text x="240" y="85" fill={inkHex}>pulse</text>
        </>
      )}

      {game === 'key-tower' && (
        <>
          {[112, 240, 368].map((x, lane) => (
            <g key={x}>
              <path d={`M${x} 38V170`} stroke={ruleHex} strokeWidth="1.2" strokeDasharray="4 6" />
              {/* Lane creep */}
              <rect
                x={x - 44}
                y={52 + lane * 22}
                width="88"
                height="30"
                rx="4"
                fill={plateFill}
                stroke={lane === 1 ? 'currentColor' : ruleHex}
                strokeWidth={lane === 1 ? '1.6' : '1'}
              />
              <text x={x} y={72 + lane * 22} fill={inkHex}>
                {['ray', 'anchor', 'split'][lane]}
              </text>
              {/* Bastion turret + level pips */}
              <rect x={x - 22} y="174" width="44" height="26" rx="3" fill={plateFill} stroke="currentColor" strokeWidth="1.5" />
              <path d={`M${x} 174V160`} stroke="currentColor" strokeWidth="2.5" />
              {Array.from({ length: lane === 1 ? 3 : 2 }, (_, pip) => (
                <rect key={pip} x={x - 12 + pip * 9} y="184" width="6" height="6" fill="currentColor" />
              ))}
            </g>
          ))}
        </>
      )}

      {game === 'snake-words' && (
        <>
          {/* Lattice grid */}
          <rect x="88" y="42" width="304" height="156" rx="4" stroke={ruleHex} strokeWidth="1.2" />
          {[148, 208, 268, 328].map((x) => (
            <path key={x} d={`M${x} 42V198`} stroke={ruleHex} strokeOpacity="0.6" strokeWidth="1" />
          ))}
          {[81, 120, 159].map((y) => (
            <path key={y} d={`M88 ${y}H392`} stroke={ruleHex} strokeOpacity="0.6" strokeWidth="1" />
          ))}
          {/* Segmented vector snake */}
          {[
            [118, 140],
            [144, 140],
            [170, 140],
            [170, 114],
            [196, 114],
            [222, 114],
          ].map(([sx, sy], idx, arr) => (
            <rect
              key={`${sx}-${sy}`}
              x={sx - 10}
              y={sy - 10}
              width="20"
              height="20"
              rx="3"
              fill={idx === arr.length - 1 ? 'currentColor' : plateFill}
              stroke="currentColor"
              strokeOpacity={0.4 + (idx / arr.length) * 0.6}
              strokeWidth="1.6"
            />
          ))}
          {/* Unoccluded food beacon + top word plate */}
          <circle cx="332" cy="140" r="11" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="332" cy="140" r="4" fill="currentColor" />
          <rect x="286" y="72" width="92" height="32" rx="4" fill={plateFill} stroke="currentColor" strokeWidth="1.5" />
          <text x="332" y="93" fill={inkHex}>glade</text>
        </>
      )}

      {game === 'lava-rise' && (
        <>
          {/* Thermal surface wave */}
          <path
            d="M0 194Q30 186 60 194T120 194 180 194 240 194 300 194 360 194 420 194 480 194"
            stroke="currentColor"
            strokeWidth="2"
          />
          <rect x="0" y="196" width="480" height="44" fill="currentColor" fillOpacity="0.14" />
          {/* Current + next 3 visible ledges */}
          {[
            { x: 108, y: 150, word: 'crest', locked: true },
            { x: 204, y: 118, word: 'ridge', locked: false },
            { x: 300, y: 86, word: 'spire', locked: false },
            { x: 388, y: 56, word: 'summit', locked: false },
          ].map(({ x, y, word, locked }) => (
            <g key={word} opacity={locked ? 1 : 0.76}>
              <path d={`M${x - 42} ${y + 18}H${x + 42}`} stroke="currentColor" strokeWidth="2.2" />
              <rect
                x={x - 44}
                y={y - 14}
                width="88"
                height="28"
                rx="4"
                fill={plateFill}
                stroke={locked ? 'currentColor' : ruleHex}
                strokeWidth={locked ? '1.6' : '1'}
              />
              <text x={x} y={y + 5} fill={inkHex}>{word}</text>
            </g>
          ))}
        </>
      )}

      {game === 'boss-duel' && (
        <>
          {/* Hexagonal boss core + 1.0s telegraph banner */}
          <path
            d="M160 46L194 64V100L160 118L126 100V64Z"
            fill={plateFill}
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path d="M145 78L155 83M175 78L165 83M150 96H170" stroke="currentColor" strokeWidth="1.8" />
          <rect x="214" y="64" width="212" height="28" rx="3" fill={plateFill} stroke="currentColor" strokeDasharray="4 3" />
          <text x="320" y="82" className="preview-caption" fill={theme.accentHex}>▲ TELEGRAPH 1.0S · COUNTER</text>
          {/* Phrase plate */}
          <rect x="96" y="130" width="288" height="34" rx="4" fill={plateFill} stroke="currentColor" strokeWidth="1.5" />
          <text x="240" y="152" fill={inkHex}>shield harmonic</text>
          {/* YOU / BOSS bars */}
          <rect x="96" y="178" width="288" height="6" fill={ruleHex} />
          <rect x="96" y="178" width="218" height="6" fill="currentColor" />
          <rect x="96" y="190" width="288" height="6" fill={ruleHex} />
          <rect x="96" y="190" width="174" height="6" fill={mutedHex} />
        </>
      )}
    </svg>
  );
}
