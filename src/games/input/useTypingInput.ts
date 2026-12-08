import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  GAME_LAYOUTS,
  detectKeyboardLayout,
  normalizeLayoutId,
  type GameLayoutId,
} from './layouts';
import {
  TypingInputController,
  type TypingInputSettings,
} from './TypingInputController';
import type { InputIntent, RejectionReason } from './intents';

export interface UseTypingInputOptions extends TypingInputSettings {
  initialLayout?: string;
  onIntent?: (intent: InputIntent) => void;
}

export interface UseTypingInputResult {
  controller: TypingInputController;
  focused: boolean;
  capsLock: boolean;
  layoutId: GameLayoutId;
  layoutLabel: string;
  setLayoutId: (next: GameLayoutId) => void;
  lastRejection: { reason: RejectionReason; raw: string; t: number } | null;
  clearRejection: () => void;
}

export function useTypingInput(
  hostRef: RefObject<HTMLElement | null>,
  options: UseTypingInputOptions = {},
): UseTypingInputResult {
  const onIntentRef = useRef(options.onIntent);
  onIntentRef.current = options.onIntent;

  const [controller] = useState(() => new TypingInputController(options));
  const [focused, setFocused] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [manualOverride, setManualOverride] = useState<GameLayoutId | null>(null);
  const [detectedLayout, setDetectedLayout] = useState<GameLayoutId>(() =>
    normalizeLayoutId(options.initialLayout),
  );
  const [lastRejection, setLastRejection] = useState<{
    reason: RejectionReason;
    raw: string;
    t: number;
  } | null>(null);

  controller.updateSettings(options);

  useEffect(() => {
    setDetectedLayout(normalizeLayoutId(options.initialLayout));
  }, [options.initialLayout]);

  useEffect(() => {
    let cancelled = false;
    if (options.initialLayout && options.initialLayout !== 'native') return;
    void detectKeyboardLayout().then((detected) => {
      if (!cancelled && detected) setDetectedLayout(detected);
    });
    return () => {
      cancelled = true;
    };
  }, [options.initialLayout]);

  useEffect(() => {
    const offIntent = controller.onIntent((intent) => {
      onIntentRef.current?.(intent);
    });
    const offState = controller.onStateChange(() => {
      setFocused(controller.focused);
      setCapsLock(controller.capsLock);
      setLastRejection(controller.lastRejection);
    });
    return () => {
      offIntent();
      offState();
    };
  }, [controller]);

  const attachedElementRef = useRef<HTMLElement | null>(null);
  const detachRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const element = hostRef.current;
    if (element === attachedElementRef.current) return;
    detachRef.current?.();
    detachRef.current = null;
    attachedElementRef.current = element;
    if (element) {
      detachRef.current = controller.attach(element);
    }
  });

  useEffect(
    () => () => {
      detachRef.current?.();
      detachRef.current = null;
      attachedElementRef.current = null;
    },
    [],
  );

  const setLayoutId = useCallback((next: GameLayoutId) => {
    setManualOverride(next);
  }, []);

  const clearRejection = useCallback(() => {
    controller.clearRejection();
  }, [controller]);

  const activeLayout = manualOverride ?? detectedLayout;
  const layoutLabel = useMemo(
    () => GAME_LAYOUTS[activeLayout]?.label ?? 'QWERTY (US)',
    [activeLayout],
  );

  return {
    controller,
    focused,
    capsLock,
    layoutId: activeLayout,
    layoutLabel,
    setLayoutId,
    lastRejection,
    clearRejection,
  };
}
