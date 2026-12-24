import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import { ChevronDown, ChevronUp, Hand, Keyboard } from "lucide-react";
import { cn } from "@/lib/utils";
import { displayUnit, getContentPack, learningUnits } from "@/lib/content-packs";
import { inputUnitLabel } from "@/lib/typing-feedback";
import type { PressedKeyStore } from "@/lib/pressed-key-store";
import { bindPressedKeyAttribute, syncPressedKeyAttribute } from "@/lib/pressed-key-attribute";
import {
  FINGER_NAMES,
  HEATMAP_BINS,
  fingerZoneFor,
  formatHeatmapRate,
  liveKeyboardLayout,
  locateKeyboardCharacter,
  locateKeyboardCode,
  keyboardNeedsShift,
  isKeyboardCasePair,
  oppositeShift,
  physicalKeyboardRows,
  summarizeKeyboardHeatmap,
  virtualKeyOutput,
  type FingerZone,
  type HeatmapBin,
  type KeyboardGeometry,
  type KeyboardHeatmap,
  type KeyboardHeatmapSummary,
  type KeyboardInputState,
  type LiveKey,
  type LiveKeyboardAttempt,
} from "@/lib/live-keyboard";
import "./live-keyboard.css";

// Server markup keeps the same held-key attributes without layout-effect warnings.
const useKeycapLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

export interface LiveKeyboardProps {
  layout: string;
  language: string;
  input: KeyboardInputState;
  /** Optional input-local physical subscription; static callers keep input's
   * complete held-key API and identical server-rendered markup. */
  pressedStore?: PressedKeyStore;
  pressedKeyStore?: PressedKeyStore;
  /** Physical KeyboardEvent.code press tracking (takes priority over pressedKey). */
  pressedCode?: string | null;
  /** Character-based fallback press tracking when physical code is unavailable. */
  pressedKey?: string | null;
  /** Physical keycap geometry; auto-selects ISO for qwerty-uk, qwertz, azerty. */
  geometry?: KeyboardGeometry;
  /** Colorblind-safe geometric pattern + subtle tint per finger column. */
  showFingerZones?: boolean;
  /** Per-key error-rate heatmap for results review. */
  heatmap?: KeyboardHeatmap;
  /** Learner mobile touch callback invoked with produced char and physical code. */
  onVirtualKey?: (char: string, code: string) => void;
  /** Enlarges touch hit area on [data-expected-key="true"] without shifting layout. */
  enlargeExpectedHitbox?: boolean;
  expectedCharacter?: string | null;
  lastAttempt?: LiveKeyboardAttempt | null;
  lessonKeys?: readonly string[];
  masteredKeys?: readonly string[];
  visible: boolean;
  fingerGuide: boolean;
  reducedMotion?: boolean;
  onVisibilityChange: (visible: boolean) => void;
  onFingerGuideChange?: (visible: boolean) => void;
  adaptive?: boolean;
  sessionControls?: ReactNode;
}

interface KeycapProps {
  code: string;
  base?: string;
  width: number;
  label: string;
  alternate?: string;
  wide: boolean;
  shifted: boolean;
  home?: boolean;
  isoEnter?: boolean;
  finger?: string;
  fingerZone?: FingerZone;
  expected: boolean;
  pressed: boolean;
  pressedStore?: PressedKeyStore;
  lastInput: boolean;
  incorrect: boolean;
  locked: boolean;
  mastered: boolean;
  shiftGuide: boolean;
  toggled: boolean;
  adaptive: boolean;
  heatmapBin?: HeatmapBin;
  heatmapRate?: string;
  heatmapAttempts?: number;
  heatmapErrors?: number;
  virtualChar?: string;
  onVirtualKey?: (char: string, code: string) => void;
  enlargeHitbox: boolean;
}

/** Primitive props let unchanged keycaps skip reconciliation on both physical
 * key transitions and canonical input updates. Shift still updates its labels. */
const Keycap = memo(function Keycap(props: KeycapProps) {
  const { pressedStore, code, pressed: staticPressed, virtualChar, onVirtualKey } = props;
  const keycap = useRef<HTMLSpanElement>(null);
  const pressed = (pressedStore ? pressedStore.getSnapshot(code) : false) || staticPressed;
  useKeycapLayoutEffect(() => {
    const node = keycap.current;
    if (!node || !pressedStore) return;
    if (staticPressed) {
      syncPressedKeyAttribute(node, true);
      return;
    }
    return bindPressedKeyAttribute(node, pressedStore, code);
  }, [pressedStore, code, staticPressed]);
  useKeycapLayoutEffect(() => {
    // An interrupted render may have sampled an earlier physical state. Repair
    // only this presentation attribute after every commit, before it can paint.
    if (keycap.current) {
      syncPressedKeyAttribute(
        keycap.current,
        (pressedStore ? pressedStore.getSnapshot(code) : false) || staticPressed,
      );
    }
  });
  const interactive = !!onVirtualKey && virtualChar !== undefined;
  return (
    <span
      ref={keycap}
      className={cn(
        "live-key",
        props.adaptive && "learn-key",
        props.incorrect && props.adaptive && "learn-key-incorrect",
      )}
      data-key-code={props.code}
      data-key={props.base}
      data-iso-enter={props.isoEnter || undefined}
      data-expected-key={props.expected || undefined}
      data-pressed-key={pressed || undefined}
      data-last-input={props.lastInput || undefined}
      data-incorrect-key={props.incorrect || undefined}
      data-locked={props.locked || undefined}
      data-mastered={props.mastered || undefined}
      data-home-key={props.home || undefined}
      data-shift-guide={props.shiftGuide || undefined}
      data-toggled={props.toggled || undefined}
      data-finger={props.finger}
      data-finger-zone={props.fingerZone}
      data-heatmap-bin={props.heatmapBin}
      data-heatmap-rate={props.heatmapRate}
      data-heatmap-attempts={props.heatmapAttempts}
      data-heatmap-errors={props.heatmapErrors}
      data-virtual-char={interactive ? virtualChar : undefined}
      data-enlarge-hitbox={props.enlargeHitbox || undefined}
      style={{ "--key-units": props.width } as CSSProperties}
      onPointerDown={interactive ? (event) => event.preventDefault() : undefined}
      onClick={
        interactive && onVirtualKey && virtualChar !== undefined
          ? () => onVirtualKey(virtualChar, code)
          : undefined
      }
    >
      {props.enlargeHitbox && (
        <span
          className="live-key-hitbox"
          data-testid="expected-key-hitbox"
          aria-hidden="true"
        />
      )}
      <span className={cn("live-key-label", props.wide && "live-key-label-wide")}>
        {props.alternate && (
          <span className="live-key-alternate" data-selected={props.shifted || undefined}>
            {props.alternate}
          </span>
        )}
        <span data-selected={!props.shifted || undefined}>{props.label}</span>
      </span>
      {props.heatmapRate !== undefined && (
        <span className="live-key-rate">{props.heatmapRate}</span>
      )}
      {props.home && <i className="live-key-home" />}
      {props.mastered && <i className="live-key-mastered" />}
    </span>
  );
});

interface KeyboardRowProps {
  row: readonly LiveKey[];
  isoEnterTopSlot?: boolean;
  packId: string;
  known: ReadonlySet<string> | null;
  mastered: ReadonlySet<string>;
  expectedCode?: string;
  actualCode?: string;
  incorrect: boolean;
  shiftGuideCode?: string;
  typingModifier: boolean;
  capsLock: boolean;
  pressedMask: number;
  pressedStore?: PressedKeyStore;
  fingerGuide: boolean;
  showFingerZones: boolean;
  adaptive: boolean;
  heatmapSummary: KeyboardHeatmapSummary | null;
  onVirtualKey?: (char: string, code: string) => void;
  enlargeExpectedHitbox: boolean;
}

/** Expected/actual signals are local to this row. Ordinary canonical input
 * therefore leaves the other rows' model mapping and key prop comparisons alone. */
const KeyboardRow = memo(function KeyboardRow({
  row, isoEnterTopSlot = false, packId, known, mastered, expectedCode, actualCode, incorrect,
  shiftGuideCode, typingModifier, capsLock, pressedMask, pressedStore,
  fingerGuide, showFingerZones, adaptive, heatmapSummary, onVirtualKey, enlargeExpectedHitbox,
}: KeyboardRowProps) {
  return (
    <div className={cn("live-keyboard-row", adaptive && "learn-keyboard-row")}>
      {row.map((key, index) => {
        const actualKey = actualCode === key.code;
        const isKnown = !known || key.base === " " || !key.base ||
          known.has(key.base.toLocaleLowerCase(packId));
        const isMastered = !!key.base && mastered.has(key.base.toLocaleLowerCase(packId));
        const shifted = typingModifier && !!key.shifted;
        const label = isKeyboardCasePair(key) && typingModifier !== capsLock
          ? key.base!.toLocaleUpperCase(packId) : key.label;
        const heat = heatmapSummary?.byCode.get(key.code);
        const isExpected = expectedCode === key.code;
        const virtualChar = onVirtualKey
          ? virtualKeyOutput(key, { typingModifier, capsLock, packId })
          : undefined;
        return (
          <Keycap
            key={key.code}
            code={key.code}
            base={key.base}
            width={key.width}
            label={label}
            alternate={key.shifted && key.base && key.shifted !== key.base.toLocaleUpperCase(packId) ? key.shifted : undefined}
            wide={key.label.length > 1}
            shifted={shifted}
            home={key.home}
            isoEnter={key.isoEnter}
            finger={fingerGuide || showFingerZones ? key.finger : undefined}
            fingerZone={showFingerZones ? fingerZoneFor(key.finger) : undefined}
            expected={isExpected}
            pressed={(pressedMask & (1 << index)) !== 0}
            pressedStore={pressedStore}
            lastInput={actualKey}
            incorrect={actualKey && incorrect}
            locked={!isKnown}
            mastered={isMastered}
            shiftGuide={shiftGuideCode === key.code}
            toggled={key.code === "CapsLock" && capsLock}
            adaptive={adaptive}
            heatmapBin={heat?.bin}
            heatmapRate={heat?.formattedRate}
            heatmapAttempts={heat?.attempts}
            heatmapErrors={heat?.errors}
            virtualChar={virtualChar}
            onVirtualKey={onVirtualKey}
            enlargeHitbox={enlargeExpectedHitbox && isExpected}
          />
        );
      })}
      {isoEnterTopSlot && (
        <span
          className="live-key-iso-enter-top"
          data-iso-enter-top="true"
          style={{ "--key-units": 1.5 } as CSSProperties}
        />
      )}
    </div>
  );
});

const NativeKeycap = memo(function NativeKeycap({
  character, expected, pressed, incorrect, locked, onVirtualKey, enlargeHitbox,
}: {
  character: string;
  expected: boolean;
  pressed: boolean;
  incorrect: boolean;
  locked: boolean;
  onVirtualKey?: (char: string, code: string) => void;
  enlargeHitbox: boolean;
}) {
  return (
    <span
      className="live-character"
      data-key={character}
      data-expected-key={expected || undefined}
      data-pressed-key={pressed || undefined}
      data-incorrect-key={incorrect || undefined}
      data-locked={locked || undefined}
      data-enlarge-hitbox={enlargeHitbox || undefined}
      onPointerDown={onVirtualKey ? (event) => event.preventDefault() : undefined}
      onClick={onVirtualKey ? () => onVirtualKey(character, "") : undefined}
    >
      {enlargeHitbox && (
        <span
          className="live-key-hitbox"
          data-testid="expected-key-hitbox"
          aria-hidden="true"
        />
      )}
      {character === " " ? "space" : displayUnit(character)}
    </span>
  );
});

export const LiveKeyboard = memo(function LiveKeyboard({
  layout,
  language,
  input,
  pressedStore,
  pressedKeyStore,
  pressedCode,
  pressedKey,
  geometry,
  showFingerZones = false,
  heatmap,
  onVirtualKey,
  enlargeExpectedHitbox = false,
  expectedCharacter,
  lastAttempt,
  lessonKeys,
  masteredKeys,
  visible,
  fingerGuide,
  reducedMotion = false,
  onVisibilityChange,
  onFingerGuideChange,
  adaptive = false,
  sessionControls,
}: LiveKeyboardProps) {
  const id = useId();
  const activeStore = pressedStore ?? pressedKeyStore;
  const mapping = useMemo(
    () => liveKeyboardLayout(layout, language, geometry),
    [layout, language, geometry],
  );
  const displayRows = useMemo(
    () => physicalKeyboardRows(mapping),
    [mapping],
  );
  const isIso = mapping.mapped && mapping.geometry === "iso";
  const rowForCode = useMemo(() => {
    const rows = new Map<string, number>();
    displayRows.forEach((row, index) => row.forEach((key) => rows.set(key.code, index)));
    return rows;
  }, [displayRows]);
  const pack = getContentPack(language);
  const expected = locateKeyboardCharacter(mapping, expectedCharacter);
  // A committed IME/autocorrect batch cannot identify the physical key used.
  const actualKey =
    lastAttempt?.provenance === "keyboard"
      ? (lastAttempt.code
          ? locateKeyboardCode(mapping, lastAttempt.code)
          : null) ?? locateKeyboardCharacter(mapping, lastAttempt.typed)?.key ?? null
      : null;
  const extraPressedCode = useMemo(() => {
    if (pressedCode != null && pressedCode !== "") {
      return locateKeyboardCode(mapping, pressedCode)?.code ?? null;
    }
    if (pressedKey != null && pressedKey !== "") {
      return locateKeyboardCharacter(mapping, pressedKey)?.key.code ?? null;
    }
    return null;
  }, [mapping, pressedCode, pressedKey]);
  const heatmapSummary = useMemo(
    () =>
      heatmap && mapping.mapped
        ? summarizeKeyboardHeatmap(mapping, heatmap, language)
        : null,
    [heatmap, mapping, language],
  );
  const shift =
    expected && keyboardNeedsShift(expected, input.capsLock)
      ? oppositeShift(expected.key.finger)
      : null;
  const known = useMemo(
    () =>
      lessonKeys
        ? new Set(lessonKeys.map((key) => key.toLocaleLowerCase(pack.id)))
        : null,
    [lessonKeys, pack.id],
  );
  const mastered = useMemo(
    () => new Set(masteredKeys?.map((key) => key.toLocaleLowerCase(pack.id))),
    [masteredKeys, pack.id],
  );
  // Adaptive lessons show the units they teach, so मा lights up म and ा.
  const nativeCharacters = adaptive ? [...pack.learningOrder, " "] : mapping.characters;
  const nativeUnits = (letter: string | null | undefined) =>
    letter == null ? [] : adaptive ? learningUnits(pack, letter) : [letter];
  const expectedUnits = nativeUnits(expectedCharacter);
  const incorrectUnits = lastAttempt && !lastAttempt.correct
    ? nativeUnits(lastAttempt.typed).filter((unit) => !adaptive || !nativeUnits(lastAttempt.expected).includes(unit))
    : [];
  const expectedLabel =
    expectedCharacter == null
      ? "Free practice"
      : inputUnitLabel(expectedCharacter);
  const typingModifier =
    input.pressedCodes.some((code) => code.startsWith("Shift")) ||
    (pressedCode != null && pressedCode.startsWith("Shift"));
  const expectedRow = rowForCode.get(expected?.key.code ?? "");
  const actualRow = rowForCode.get(actualKey?.code ?? "");
  const shiftGuideRow = rowForCode.get(shift ?? "");
  const inputMode = input.composing
    ? "Composing · your committed text will appear above"
    : input.deadKey
      ? "Dead key · waiting for the completed character"
      : null;
  const heatmapDescription = heatmapSummary
    ? ` Heatmap showing ${heatmapSummary.measuredKeys} measured keys, ${heatmapSummary.totalErrors} errors across ${heatmapSummary.totalAttempts} attempts.`
    : "";
  const description = `${mapping.label} logical keyboard. ${mapping.reference}. ${expectedCharacter == null ? "No next character is prescribed." : `Expected ${expectedLabel}.`}${lastAttempt ? ` Last input ${inputUnitLabel(lastAttempt.typed)}${lastAttempt.correct ? "" : ", incorrect"}.` : ""}${heatmapDescription}`;
  return (
    <section
      className="live-keyboard"
      data-testid="live-keyboard"
      data-reduced-motion={reducedMotion || undefined}
      aria-label="Live keyboard guide"
    >
      <div className="live-keyboard-toolbar">
        <div className="live-keyboard-title">
          <Keyboard size={15} aria-hidden="true" />
          <span>
            Keyboard
            <span className="live-keyboard-layout">{mapping.label}</span>
          </span>
        </div>
        {sessionControls && (
          <div className="live-keyboard-session-controls">
            {sessionControls}
          </div>
        )}
        <div className="live-keyboard-actions">
          {visible && onFingerGuideChange && (
            <button
              type="button"
              className="live-keyboard-control"
              aria-label="Finger guide"
              aria-pressed={fingerGuide}
              onClick={() => onFingerGuideChange(!fingerGuide)}
            >
              <Hand size={14} aria-hidden="true" />
              <span>Finger guide</span>
            </button>
          )}
          <button
            type="button"
            className="live-keyboard-control"
            aria-expanded={visible}
            aria-controls={visible ? `${id}-board` : undefined}
            onClick={() => onVisibilityChange(!visible)}
          >
            {visible ? (
              <ChevronUp size={14} aria-hidden="true" />
            ) : (
              <ChevronDown size={14} aria-hidden="true" />
            )}
            <span>{visible ? "Hide keyboard" : "Show keyboard"}</span>
          </button>
        </div>
      </div>
      {visible && (
        <>
          <div
            id={`${id}-board`}
            className={cn("live-keyboard-board", adaptive && "learn-keyboard")}
            data-testid="live-keyboard-board"
            data-mapped={mapping.mapped}
            data-geometry={geometry ?? (isIso ? "iso" : undefined)}
            data-finger-zones={showFingerZones || undefined}
            data-heatmap={heatmapSummary ? "true" : undefined}
            data-virtual-keys={onVirtualKey ? "true" : undefined}
            data-enlarge-hitbox={enlargeExpectedHitbox || undefined}
            role="img"
            aria-label={description}
          >
            <div aria-hidden="true" dir="ltr" className="live-keyboard-keys">
              {mapping.mapped ? (
                displayRows.map((row, rowIndex) => (
                  <KeyboardRow
                    key={rowIndex}
                    row={row}
                    isoEnterTopSlot={isIso && rowIndex === 1}
                    packId={pack.id}
                    known={known}
                    mastered={mastered}
                    expectedCode={expectedRow === rowIndex ? expected?.key.code : undefined}
                    actualCode={actualRow === rowIndex ? actualKey?.code : undefined}
                    incorrect={actualRow === rowIndex && lastAttempt?.correct === false}
                    shiftGuideCode={shiftGuideRow === rowIndex ? shift ?? undefined : undefined}
                    typingModifier={typingModifier}
                    capsLock={input.capsLock === true}
                    // Physical ANSI/ISO rows contain at most 14 keys. Static callers
                    // retain local held chords; observed stores update leaves.
                    pressedMask={row.reduce((mask, key, index) => {
                      const fromInput = !activeStore && input.pressedCodes.includes(key.code);
                      const fromExtra = extraPressedCode === key.code;
                      return fromInput || fromExtra ? mask | (1 << index) : mask;
                    }, 0)}
                    pressedStore={activeStore}
                    fingerGuide={fingerGuide}
                    showFingerZones={showFingerZones}
                    adaptive={adaptive}
                    heatmapSummary={heatmapSummary}
                    onVirtualKey={onVirtualKey}
                    enlargeExpectedHitbox={enlargeExpectedHitbox}
                  />
                ))
              ) : (
                <div
                  className="live-keyboard-native"
                  dir={pack.direction}
                  lang={pack.id}
                >
                  {nativeCharacters.map((character) => {
                    const isExpected = expectedUnits.includes(character);
                    return (
                      <NativeKeycap
                        key={character}
                        character={character}
                        expected={isExpected}
                        pressed={!pressedCode && pressedKey === character}
                        incorrect={incorrectUnits.includes(character)}
                        locked={!!known && character !== " " && !learningUnits(pack, character.toLocaleLowerCase(pack.id)).every(unit => known.has(unit))}
                        onVirtualKey={onVirtualKey}
                        enlargeHitbox={enlargeExpectedHitbox && isExpected}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>
          <div className="live-keyboard-feedback">
            <p data-testid="keyboard-next">
              <span className="live-keyboard-next-dot" aria-hidden="true" />
              {expectedCharacter == null ? (
                "Free practice"
              ) : (
                <>
                  Next{" "}
                  <kbd>
                    <bdi>{expectedLabel}</bdi>
                  </kbd>
                </>
              )}
              {fingerGuide && expected?.key.finger && (
                <span className="live-keyboard-finger">
                  {FINGER_NAMES[expected.key.finger]}
                  {shift ? " + opposite Shift" : ""}
                </span>
              )}
            </p>
            {lastAttempt && (
              <p
                data-testid="keyboard-last-input"
                data-incorrect={!lastAttempt.correct || undefined}
              >
                Typed{" "}
                <kbd>
                  <bdi>{inputUnitLabel(lastAttempt.typed)}</bdi>
                </kbd>
                {!lastAttempt.correct && (
                  <span>
                    {" "}
                    · expected <bdi>{inputUnitLabel(lastAttempt.expected)}</bdi>
                  </span>
                )}
                {lastAttempt.provenance === "composition" && (
                  <span> · composed text</span>
                )}
              </p>
            )}
          </div>
          <div className="live-keyboard-caption">
            <span>
              {inputMode ?? mapping.reference}
              {!mapping.mapped &&
                ". Committed characters are shown; physical keys are not inferred."}
            </span>
            {heatmapSummary ? (
              <div
                className="live-keyboard-heatmap-legend"
                data-testid="live-keyboard-heatmap-legend"
                role="list"
                aria-label="Key error rate legend"
                data-total-attempts={heatmapSummary.totalAttempts}
                data-total-errors={heatmapSummary.totalErrors}
              >
                {HEATMAP_BINS.map((spec) => (
                  <span
                    key={spec.bin}
                    role="listitem"
                    className="live-heatmap-bin-item"
                    data-heatmap-bin={spec.bin}
                    data-bin-count={heatmapSummary.binCounts[spec.bin]}
                  >
                    <i
                      className="live-heatmap-swatch"
                      data-heatmap-bin={spec.bin}
                      aria-hidden="true"
                    />
                    <span>{spec.label}</span>
                    <span className="live-heatmap-count">
                      ({heatmapSummary.binCounts[spec.bin]})
                    </span>
                  </span>
                ))}
                <span
                  className="live-heatmap-totals"
                  data-testid="live-keyboard-heatmap-totals"
                >
                  {heatmapSummary.totalErrors} / {heatmapSummary.totalAttempts} errors
                  {heatmapSummary.overallPercent !== null
                    ? ` (${formatHeatmapRate(heatmapSummary.overallPercent)})`
                    : ""}
                </span>
              </div>
            ) : (
              mapping.mapped && (
                <span className="live-keyboard-legend">
                  <i className="live-legend-next" />
                  Next
                  <i className="live-legend-held" />
                  Held
                  <i className="live-legend-error" />
                  Mistake
                </span>
              )
            )}
            {showFingerZones && mapping.mapped && (
              <span
                className="live-keyboard-zone-legend"
                data-testid="live-keyboard-zone-legend"
              >
                Zones, bar under each key: pinky (solid) · ring (long dashes) · middle (short dashes) · left index (dash-dot) · right index (paired dashes) · thumb (fine dots)
              </span>
            )}
            {known && (
              <span>
                Dimmed keys: not introduced yet
                {mastered.size > 0 ? " · dot: mastered" : ""}
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
});
