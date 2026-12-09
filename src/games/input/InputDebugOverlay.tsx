import { useEffect, useState } from 'react';
import type { TypingInputController, InputDiagnosticsSnapshot } from './TypingInputController';
import { isInputDebugEnabled, type InputIntent } from './intents';

function formatIntent(intent: InputIntent): string {
  switch (intent.kind) {
    case 'char':
      return `char "${intent.char === ' ' ? '␣' : intent.char}" [${intent.code ?? intent.source}]`;
    case 'backspace':
      return 'backspace';
    case 'commit':
      return 'commit';
    case 'special':
      return `special:${intent.action}`;
    case 'rejected':
      return `rejected:${intent.reason} (${JSON.stringify(intent.raw)})`;
  }
}

export function InputDebugOverlay({
  controller,
  layoutLabel,
}: {
  controller: TypingInputController;
  layoutLabel?: string;
}) {
  const [enabled] = useState(() => isInputDebugEnabled());
  const [snapshot, setSnapshot] = useState<InputDiagnosticsSnapshot>(() =>
    controller.diagnostics(),
  );

  useEffect(() => {
    if (!enabled) return;
    const refresh = () => setSnapshot(controller.diagnostics());
    const off = controller.onStateChange(refresh);
    const timer = setInterval(refresh, 200);
    return () => {
      off();
      clearInterval(timer);
    };
  }, [controller, enabled]);

  if (!enabled) return null;

  const p50 = snapshot.latencyP50Ms === null ? '—' : `${snapshot.latencyP50Ms.toFixed(2)} ms`;
  const p95 = snapshot.latencyP95Ms === null ? '—' : `${snapshot.latencyP95Ms.toFixed(2)} ms`;

  return (
    <aside
      data-testid="input-debug-overlay"
      aria-label="Input diagnostics overlay"
      style={{
        position: 'fixed',
        right: 12,
        bottom: 12,
        zIndex: 50,
        width: 'min(340px, calc(100vw - 24px))',
        maxHeight: '52vh',
        overflow: 'auto',
        padding: '10px 12px',
        borderRadius: 8,
        border: '1px solid rgba(255,255,255,0.16)',
        background: 'rgba(10, 10, 14, 0.94)',
        color: '#F2EDE4',
        fontFamily: '"JetBrains Mono Variable", ui-monospace, monospace',
        fontSize: 11,
        lineHeight: 1.5,
        pointerEvents: 'none',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, fontWeight: 600 }}>
        <span>INPUT TELEMETRY (?debug=input)</span>
        <span>{snapshot.fps} FPS</span>
      </div>
      <div data-testid="input-debug-metrics" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px 10px', marginBottom: 6 }}>
        <span>keydown→paint p50: <strong data-testid="input-latency-p50">{p50}</strong></span>
        <span>keydown→paint p95: <strong data-testid="input-latency-p95">{p95}</strong></span>
        <span>Emitted: {snapshot.totalEmitted}</span>
        <span>Rejected: {snapshot.totalRejected}</span>
        <span>Long tasks: <strong data-testid="input-long-tasks">{snapshot.longTaskCount}</strong></span>
        <span>Layout: {layoutLabel ?? 'QWERTY'}</span>
      </div>
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: 4 }}>
        <div style={{ color: '#9CA3AF', fontSize: 10, marginBottom: 2 }}>Last {snapshot.recentIntents.length} intents</div>
        <ol data-testid="input-debug-intents" style={{ margin: 0, paddingLeft: 16 }}>
          {snapshot.recentIntents.slice().reverse().map((intent, idx) => (
            <li key={`${intent.t}-${idx}`} style={{ color: intent.kind === 'rejected' ? '#F87171' : '#D1FAE5' }}>
              {formatIntent(intent)}
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
