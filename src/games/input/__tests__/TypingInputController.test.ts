import { describe, expect, it, vi } from 'vitest';
import { TypingInputController } from '../TypingInputController';
import type { InputIntent } from '../intents';

class MockTextHost extends EventTarget {
  value = '';
  selectionStart: number | null = 0;
  selectionEnd: number | null = 0;
}

function createHost() {
  const host = new MockTextHost();
  return {
    textarea: host,
    cleanup: () => {},
  };
}

interface KeyDispatchInit {
  key?: string;
  code?: string;
  keyCode?: number;
  repeat?: boolean;
  isComposing?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  altGraph?: boolean;
  modifierCapsLock?: boolean;
  timeStampOverride?: number;
}

function dispatchKey(
  target: EventTarget,
  type: 'keydown' | 'keyup',
  init: KeyDispatchInit = {},
) {
  const event = new Event(type, { cancelable: true });
  const caps = !!init.modifierCapsLock;
  const altGr = !!init.altGraph;
  Object.defineProperties(event, {
    key: { value: init.key ?? '' },
    code: { value: init.code ?? '' },
    keyCode: { value: init.keyCode ?? 0 },
    repeat: { value: !!init.repeat },
    isComposing: { value: !!init.isComposing },
    ctrlKey: { value: !!init.ctrlKey },
    metaKey: { value: !!init.metaKey },
    altKey: { value: !!init.altKey },
    shiftKey: { value: !!init.shiftKey },
    getModifierState: {
      value: (mod: string) =>
        (mod === 'AltGraph' && altGr) ||
        (mod === 'CapsLock' && caps),
    },
  });
  if (init.timeStampOverride !== undefined) {
    Object.defineProperty(event, 'timeStamp', { value: init.timeStampOverride });
  }
  target.dispatchEvent(event);
  return event;
}

function dispatchInputEvent(
  target: EventTarget,
  type: 'beforeinput' | 'input',
  init: { inputType: string; data?: string | null; isComposing?: boolean; timeStampOverride?: number },
) {
  const event = new Event(type, { cancelable: type === 'beforeinput' });
  Object.defineProperties(event, {
    inputType: { value: init.inputType },
    data: { value: init.data ?? null },
    isComposing: { value: !!init.isComposing },
  });
  if (init.timeStampOverride !== undefined) {
    Object.defineProperty(event, 'timeStamp', { value: init.timeStampOverride });
  }
  target.dispatchEvent(event);
  return event;
}

function dispatchComposition(
  target: EventTarget,
  type: 'compositionstart' | 'compositionupdate' | 'compositionend',
  data: string,
  timeStampOverride?: number,
) {
  const event = new Event(type, { cancelable: false });
  Object.defineProperty(event, 'data', { value: data });
  if (timeStampOverride !== undefined) {
    Object.defineProperty(event, 'timeStamp', { value: timeStampOverride });
  }
  target.dispatchEvent(event);
  return event;
}

describe('Phase 1 — TypingInputController (§4.2 event rules & property checks)', () => {
  it('timestamps every intent in monotonic performance.now() space, never Date.now()', () => {
    const { textarea, cleanup } = createHost();
    const clock = 1234.5;
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({ now: () => clock });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    dispatchKey(textarea, 'keydown', { key: 'a', code: 'KeyA', timeStampOverride: 1230.25 });
    // Simulate an epoch-scale bogus timeStamp; controller must fall back to injected monotonic clock
    dispatchKey(textarea, 'keydown', { key: 'b', code: 'KeyB', timeStampOverride: 1_700_000_000_000 });

    expect(intents).toHaveLength(2);
    expect(intents[0]).toMatchObject({ kind: 'char', char: 'a', code: 'KeyA', t: 1230.25, source: 'key' });
    expect(intents[1]).toMatchObject({ kind: 'char', char: 'b', code: 'KeyB', t: 1234.5, source: 'key' });

    ctrl.detach();
    cleanup();
  });

  it('prevents default on desktop single-char keydown so textarea never accumulates raw text', () => {
    const { textarea, cleanup } = createHost();
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController();
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    const ev = dispatchKey(textarea, 'keydown', { key: 'k', code: 'KeyK' });
    expect(ev.defaultPrevented).toBe(true);
    expect(textarea.value).toBe('');
    expect(intents).toEqual([{ kind: 'char', char: 'k', code: 'KeyK', t: expect.any(Number), source: 'key' }]);

    ctrl.detach();
    cleanup();
  });

  it('allows AltGr characters while rejecting Ctrl/Meta/Alt shortcuts', () => {
    const { textarea, cleanup } = createHost();
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({ now: () => 100 });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    // AltGr on European keyboards sets ctrlKey + altKey + AltGraph
    const altGrEv = dispatchKey(textarea, 'keydown', {
      key: '€',
      code: 'KeyE',
      ctrlKey: true,
      altKey: true,
      altGraph: true,
    });
    expect(altGrEv.defaultPrevented).toBe(true);

    // Ctrl+C shortcut -> rejected:'shortcut'
    const copyEv = dispatchKey(textarea, 'keydown', { key: 'c', code: 'KeyC', ctrlKey: true });
    expect(copyEv.defaultPrevented).toBe(false);

    // Meta+V shortcut -> rejected:'shortcut'
    dispatchKey(textarea, 'keydown', { key: 'v', code: 'KeyV', metaKey: true });

    expect(intents.map((i) => (i.kind === 'char' ? `char:${i.char}` : `rej:${(i as { reason: string }).reason}`))).toEqual([
      'char:€',
      'rej:shortcut',
      'rej:shortcut',
    ]);

    ctrl.detach();
    cleanup();
  });

  it('rejects key repeat by default and allows it when allowRepeat is enabled', () => {
    const { textarea, cleanup } = createHost();
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({ now: () => 50 });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    const rep = dispatchKey(textarea, 'keydown', { key: 's', code: 'KeyS', repeat: true });
    expect(rep.defaultPrevented).toBe(true);
    expect(intents[0]).toMatchObject({ kind: 'rejected', reason: 'repeat', raw: 's' });

    ctrl.updateSettings({ allowRepeat: true });
    dispatchKey(textarea, 'keydown', { key: 's', code: 'KeyS', repeat: true });
    expect(intents[1]).toMatchObject({ kind: 'char', char: 's', code: 'KeyS' });

    ctrl.detach();
    cleanup();
  });

  it('handles dead keys (´ + a -> á), multi-grapheme IME commits, and soft-keyboard deduplication', () => {
    const { textarea, cleanup } = createHost();
    let clock = 200;
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({ now: () => clock });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    // Dead key press: must NOT preventDefault during composition
    const deadEv = dispatchKey(textarea, 'keydown', { key: 'Dead', code: 'Quote', timeStampOverride: clock });
    expect(deadEv.defaultPrevented).toBe(false);
    dispatchComposition(textarea, 'compositionstart', '´', clock);

    clock += 20;
    const composingKey = dispatchKey(textarea, 'keydown', {
      key: 'a',
      code: 'KeyA',
      isComposing: true,
      timeStampOverride: clock,
    });
    expect(composingKey.defaultPrevented).toBe(false);

    // Decomposed NFD 'a\u0301' committed -> normalized to single NFC 'á' grapheme
    clock += 10;
    dispatchComposition(textarea, 'compositionend', 'a\u0301', clock);

    // Browser trailing input echo within 50 ms -> suppressed
    clock += 5;
    dispatchInputEvent(textarea, 'input', {
      inputType: 'insertFromComposition',
      data: 'á',
      timeStampOverride: clock,
    });

    // Multi-char IME commit ('calm')
    clock += 100;
    dispatchComposition(textarea, 'compositionstart', '', clock);
    dispatchComposition(textarea, 'compositionend', 'calm', clock);

    // Soft-keyboard Unidentified keydown followed by beforeinput + input echo within 50 ms
    clock += 100;
    dispatchKey(textarea, 'keydown', { key: 'Unidentified', code: '', timeStampOverride: clock });
    dispatchInputEvent(textarea, 'beforeinput', { inputType: 'insertText', data: 'z', timeStampOverride: clock });
    clock += 12;
    dispatchInputEvent(textarea, 'input', { inputType: 'insertText', data: 'z', timeStampOverride: clock });

    // Rapid double-letter ('o' then 'o' 15 ms apart) on soft keyboard must emit BOTH 'o's
    clock += 15;
    dispatchInputEvent(textarea, 'beforeinput', { inputType: 'insertText', data: 'o', timeStampOverride: clock });
    dispatchInputEvent(textarea, 'input', { inputType: 'insertText', data: 'o', timeStampOverride: clock + 1 });
    clock += 15;
    dispatchInputEvent(textarea, 'beforeinput', { inputType: 'insertText', data: 'o', timeStampOverride: clock });
    dispatchInputEvent(textarea, 'input', { inputType: 'insertText', data: 'o', timeStampOverride: clock + 1 });

    const chars = intents.filter((i) => i.kind === 'char');
    const composingRej = intents.filter((i) => i.kind === 'rejected' && i.reason === 'composing');
    expect(composingRej).toHaveLength(2);
    expect(chars.map((c) => `${c.source}:${c.char}`)).toEqual([
      'ime:á',
      'ime:c',
      'ime:a',
      'ime:l',
      'ime:m',
      'soft:z',
      'soft:o',
      'soft:o',
    ]);

    ctrl.detach();
    cleanup();
  });

  it('rejects paste/drop, sets lastRejection, and auto-clears warning on next valid key', () => {
    const { textarea, cleanup } = createHost();
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({ now: () => 300 });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    const pasteBefore = dispatchInputEvent(textarea, 'beforeinput', {
      inputType: 'insertFromPaste',
      data: 'cheated',
    });
    expect(pasteBefore.defaultPrevented).toBe(true);
    expect(ctrl.lastRejection).toMatchObject({ reason: 'paste', raw: 'cheated' });

    dispatchKey(textarea, 'keydown', { key: 'f', code: 'KeyF' });
    expect(ctrl.lastRejection).toBeNull();

    // Drop event also rejected
    const dropEv = new Event('drop', { cancelable: true });
    Object.defineProperty(dropEv, 'dataTransfer', {
      value: { getData: () => 'dropped-word' },
    });
    textarea.dispatchEvent(dropEv);
    expect(dropEv.defaultPrevented).toBe(true);
    expect(ctrl.lastRejection).toMatchObject({ reason: 'paste', raw: 'dropped-word' });

    ctrl.detach();
    cleanup();
  });

  it('routes Enter / insertLineBreak, Escape, and optional Tab lock-release according to mode policy', () => {
    const { textarea, cleanup } = createHost();
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({ modeId: 'word-invaders', now: () => 400 });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    dispatchKey(textarea, 'keydown', { key: 'Enter', code: 'Enter' });
    expect(intents.at(-1)).toEqual({ kind: 'special', action: 'emp', t: expect.any(Number) });

    // Tab not trapped by default
    const tabDefault = dispatchKey(textarea, 'keydown', { key: 'Tab', code: 'Tab' });
    expect(tabDefault.defaultPrevented).toBe(false);

    // Tab releases lock when user enables tabReleaseLock
    ctrl.updateSettings({ tabReleaseLock: true });
    const tabBound = dispatchKey(textarea, 'keydown', { key: 'Tab', code: 'Tab' });
    expect(tabBound.defaultPrevented).toBe(true);
    expect(intents.at(-1)).toEqual({ kind: 'special', action: 'release-lock', t: expect.any(Number) });

    // Escape pauses
    const escEv = dispatchKey(textarea, 'keydown', { key: 'Escape', code: 'Escape' });
    expect(escEv.defaultPrevented).toBe(true);
    expect(intents.at(-1)).toEqual({ kind: 'special', action: 'pause', t: expect.any(Number) });

    ctrl.updateSettings({ modeId: 'signal-run' });
    const mobileEnter = dispatchInputEvent(textarea, 'beforeinput', { inputType: 'insertLineBreak' });
    expect(mobileEnter.defaultPrevented).toBe(true);
    expect(intents.at(-1)).toEqual({ kind: 'commit', t: expect.any(Number) });

    ctrl.updateSettings({ modeId: 'ghost-gp' });
    const countBefore = intents.length;
    dispatchKey(textarea, 'keydown', { key: 'Enter', code: 'Enter' });
    expect(intents).toHaveLength(countBefore);

    ctrl.detach();
    cleanup();
  });

  it('auto-pauses on external blur, tracks CapsLock live, and folds curly quotes by default', () => {
    const { textarea, cleanup } = createHost();
    const onAutoPause = vi.fn();
    let paused = false;
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({
      now: () => 500,
      isPaused: () => paused,
      onAutoPause: (reason) => {
        paused = true;
        onAutoPause(reason);
      },
    });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    // Caps Lock on keydown -> clears on keyup; curly apostrophe folds to straight ASCII apostrophe
    dispatchKey(textarea, 'keydown', { key: '’', code: 'Quote', modifierCapsLock: true });
    expect(ctrl.capsLock).toBe(true);
    expect(intents.at(-1)).toMatchObject({ kind: 'char', char: "'" });

    dispatchKey(textarea, 'keyup', { key: "'", code: 'Quote', modifierCapsLock: false });
    expect(ctrl.capsLock).toBe(false);

    // Blur outside player -> auto-pause
    const blurEv = new Event('blur');
    Object.defineProperty(blurEv, 'relatedTarget', { value: new EventTarget() });
    textarea.dispatchEvent(blurEv);
    expect(onAutoPause).toHaveBeenCalledWith('blur');

    // Keys while paused -> rejected:'paused'
    dispatchKey(textarea, 'keydown', { key: 'a', code: 'KeyA' });
    expect(intents.at(-1)).toMatchObject({ kind: 'rejected', reason: 'paused', raw: 'a' });

    ctrl.detach();
    cleanup();
  });

  it('property test: across 250 random raw event streams, every press yields exactly one accounted outcome and never duplicates', () => {
    const { textarea, cleanup } = createHost();
    for (let seed = 1; seed <= 250; seed++) {
      let s = seed >>> 0;
      const rand = () => {
        s ^= s << 13;
        s ^= s >>> 17;
        s ^= s << 5;
        return (s >>> 0) / 4_294_967_296;
      };
      let clock = 1000;
      let paused = false;
      const intents: InputIntent[] = [];
      const ctrl = new TypingInputController({
        modeId: 'word-invaders',
        now: () => clock,
        isPaused: () => paused,
      });
      ctrl.onIntent((i) => intents.push(i));
      ctrl.attach(textarea);

      let expectedAccounted = 0;
      const steps = 12 + Math.floor(rand() * 18);
      for (let step = 0; step < steps; step++) {
        clock += 60;
        const roll = rand();
        if (roll < 0.45) {
          const ch = 'abcdefghijklmnopqrstuvwxyz'[Math.floor(rand() * 26)];
          dispatchKey(textarea, 'keydown', { key: ch, code: `Key${ch.toUpperCase()}`, timeStampOverride: clock });
          expectedAccounted++;
        } else if (roll < 0.6) {
          dispatchKey(textarea, 'keydown', { key: 'x', code: 'KeyX', repeat: true, timeStampOverride: clock });
          expectedAccounted++;
        } else if (roll < 0.72) {
          dispatchKey(textarea, 'keydown', { key: 'c', code: 'KeyC', ctrlKey: true, timeStampOverride: clock });
          expectedAccounted++;
        } else if (roll < 0.84) {
          dispatchInputEvent(textarea, 'beforeinput', {
            inputType: 'insertFromPaste',
            data: 'abc',
            timeStampOverride: clock,
          });
          expectedAccounted++;
        } else if (roll < 0.94) {
          dispatchKey(textarea, 'keydown', { key: 'Backspace', code: 'Backspace', timeStampOverride: clock });
          expectedAccounted++;
        } else {
          paused = !paused;
        }
      }

      expect(intents.length).toBe(expectedAccounted);
      const diag = ctrl.diagnostics();
      expect(diag.totalEmitted + diag.totalRejected).toBe(expectedAccounted);
      ctrl.detach();
    }
    cleanup();
  });

  it('dedupes CDP/webview keydown + beforeinput(insertText) + input(insertText) in arcade mode while preserving rapid double letters', () => {
    const { textarea, cleanup } = createHost();
    let clock = 500;
    const intents: InputIntent[] = [];
    const ctrl = new TypingInputController({
      modeId: 'ghost-gp',
      wordBufferHost: false,
      now: () => clock,
    });
    ctrl.onIntent((i) => intents.push(i));
    ctrl.attach(textarea);

    // 1. Webview / CDP single press('t'): keydown('t') + beforeinput(insertText 't') + input(insertText 't') within 5ms -> MUST emit only 1 't'!
    dispatchKey(textarea, 'keydown', { key: 't', code: 'KeyT', timeStampOverride: clock });
    clock += 2;
    dispatchInputEvent(textarea, 'beforeinput', {
      inputType: 'insertText',
      data: 't',
      timeStampOverride: clock,
    });
    clock += 1;
    dispatchInputEvent(textarea, 'input', {
      inputType: 'insertText',
      data: 't',
      timeStampOverride: clock,
    });
    expect(intents.filter((i) => i.kind === 'char').map((i) => i.char)).toEqual(['t']);

    // 2. Rapid human double-letter on desktop keyboard ('t' then 't' 20ms apart) -> MUST emit 2 't's!
    clock += 20;
    dispatchKey(textarea, 'keydown', { key: 't', code: 'KeyT', timeStampOverride: clock });
    expect(intents.filter((i) => i.kind === 'char').map((i) => i.char)).toEqual(['t', 't']);

    // 3. Rapid mobile soft-keyboard double-letter ('o' then 'o' 20ms apart via Unidentified keydown + beforeinput) -> MUST emit 2 'o's!
    clock += 60;
    dispatchKey(textarea, 'keydown', { key: 'Unidentified', code: '', timeStampOverride: clock });
    dispatchInputEvent(textarea, 'beforeinput', {
      inputType: 'insertText',
      data: 'o',
      timeStampOverride: clock,
    });
    dispatchInputEvent(textarea, 'input', {
      inputType: 'insertText',
      data: 'o',
      timeStampOverride: clock,
    });
    clock += 20;
    dispatchKey(textarea, 'keydown', { key: 'Unidentified', code: '', timeStampOverride: clock });
    dispatchInputEvent(textarea, 'beforeinput', {
      inputType: 'insertText',
      data: 'o',
      timeStampOverride: clock,
    });
    dispatchInputEvent(textarea, 'input', {
      inputType: 'insertText',
      data: 'o',
      timeStampOverride: clock,
    });
    expect(intents.filter((i) => i.kind === 'char').map((i) => i.char)).toEqual([
      't',
      't',
      'o',
      'o',
    ]);

    ctrl.detach();
    cleanup();
  });
});
