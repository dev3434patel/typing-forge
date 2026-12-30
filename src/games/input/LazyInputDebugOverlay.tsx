import { Suspense } from 'react';
import { lazy } from '@/common/part';
import { isInputDebugEnabled } from './intents';
import type { TypingInputController } from './TypingInputController';

const InputDebugOverlay = lazy(() =>
  import('./InputDebugOverlay').then((module) => ({ default: module.InputDebugOverlay })),
);

/** Loads the input diagnostics panel only when the page is opened with ?debug=input. */
export function LazyInputDebugOverlay(props: { controller: TypingInputController; layoutLabel?: string }) {
  if (!isInputDebugEnabled()) return null;
  return (
    <Suspense fallback={null}>
      <InputDebugOverlay {...props} />
    </Suspense>
  );
}
