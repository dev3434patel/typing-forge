import { useCallback, useEffect, useMemo, useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { INDIC_LAYOUTS, layoutsFor } from '@/domain/indic/layouts';
import { HINDI_FEATURES } from '@/domain/indic/plans';
import { PRESET_FILES, presetProblems, type PresetJson } from '@/domain/indic/presets';
import { RULE_SETS } from '@/domain/indic/scoring';
import { useAuth } from '@/hooks/useAuth';
import { adminGrant, adminListEntitlements, adminRevoke, type AdminEntitlement, type HindiFailure } from '@/services/hindi-api';
import '@/components/hindi/hindi.css';

const KNOWN_LAYOUTS = INDIC_LAYOUTS.map((layout) => layout.id);
const KNOWN_RULES = RULE_SETS.map((rules) => rules.id);

/**
 * /hindi-admin (not indexed). Two tools: Pro grants for accounts (the server checks the admin list in
 * config admin_emails), and a preset editor that checks a preset and exports its JSON for a pull request.
 * Presets are files in presets/; the editor never changes the live site by itself.
 */
export default function HindiAdminPage() {
  return (
    <div className="forge-shell hx-page">
      <Header />
      <main id="main-content" className="forge-main max-w-6xl space-y-8">
        <header>
          <p className="eyebrow">Hindi typing admin</p>
          <h1 className="mt-2 text-3xl font-semibold">Pro access and exam presets</h1>
        </header>
        <ProGrants />
        <PresetEditor />
      </main>
      <Footer />
    </div>
  );
}

function ProGrants() {
  const { user } = useAuth();
  const [rows, setRows] = useState<AdminEntitlement[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [days, setDays] = useState(30);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const result = await adminListEntitlements(user.id);
    if (result.ok) {
      setRows(result.value);
      setError(null);
    } else {
      const failure = result as HindiFailure;
      setRows(null);
      setError(failure.reason === 'forbidden' ? 'This account is not on the admin list (SPAROWTYPE_ADMIN_EMAILS).' : failure.message);
    }
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const grant = async () => {
    if (!user || !email.includes('@')) return;
    setBusy(true);
    const result = await adminGrant(user.id, { target: { userEmail: email.trim() }, days, note: note.trim() || undefined });
    setBusy(false);
    if (result.ok) {
      setEmail('');
      setNote('');
      void load();
    } else setError((result as HindiFailure).message);
  };

  const revoke = async (userId: string) => {
    if (!user) return;
    const result = await adminRevoke(user.id, userId);
    if (result.ok) void load();
    else setError((result as HindiFailure).message);
  };

  return (
    <section className="hx-card space-y-4" aria-labelledby="admin-pro">
      <header>
        <h2 id="admin-pro">Pro access</h2>
        <span className="text-xs text-muted-foreground">No payments: Pro is granted here for a number of days.</span>
      </header>
      <ul className="grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">
        {Object.values(HINDI_FEATURES)
          .filter((feature) => feature.tier === 'pro')
          .map((feature) => (
            <li key={feature.en}>Pro: {feature.en}</li>
          ))}
      </ul>
      {!user ? (
        <p className="text-sm">Sign in with an admin account to manage Pro access.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[1fr_8rem_1fr_auto] sm:items-end">
            <label className="space-y-1 text-sm">
              <span>Account email</span>
              <input className="forge-input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span>Days</span>
              <input className="forge-input" type="number" min={1} max={3660} value={days} onChange={(event) => setDays(Math.max(1, Math.min(3660, Number(event.target.value) || 1)))} />
            </label>
            <label className="space-y-1 text-sm">
              <span>Note (optional)</span>
              <input className="forge-input" value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
            </label>
            <button type="button" className="forge-button" disabled={busy || !email.includes('@')} onClick={() => void grant()}>
              Grant Pro
            </button>
          </div>
          {error ? <p className="hx-notice">{error}</p> : null}
          {rows ? (
            <div className="overflow-x-auto">
              <table className="hx-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Valid until</th>
                    <th>Status</th>
                    <th>Granted by</th>
                    <th>Note</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.userId}>
                      <td>
                        {row.handle}
                        <br />
                        <span className="text-xs text-muted-foreground">{row.email}</span>
                      </td>
                      <td>{new Date(row.validUntil).toLocaleDateString('en-IN', { dateStyle: 'medium' })}</td>
                      <td>{row.active ? 'Active' : 'Ended'}</td>
                      <td>{row.grantedBy ?? '—'}</td>
                      <td>{row.note ?? ''}</td>
                      <td>
                        {row.active ? (
                          <button type="button" className="forge-button-secondary" onClick={() => void revoke(row.userId)}>
                            End now
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function PresetEditor() {
  const [baseId, setBaseId] = useState(PRESET_FILES[0].id);
  const [draft, setDraft] = useState<PresetJson>(() => structuredClone(PRESET_FILES[0]));
  const [copied, setCopied] = useState(false);
  const problems = useMemo(() => presetProblems(draft, KNOWN_LAYOUTS, KNOWN_RULES), [draft]);
  const json = useMemo(() => `${JSON.stringify(draft, null, 2)}\n`, [draft]);
  const hindiLayouts = layoutsFor('hi');
  const set = <K extends keyof PresetJson>(key: K, value: PresetJson[K]) => {
    setCopied(false);
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const download = () => {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${draft.id}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  return (
    <section className="hx-card space-y-4" aria-labelledby="admin-presets">
      <header>
        <h2 id="admin-presets">Exam preset editor</h2>
        <span className="text-xs text-muted-foreground">Exports presets/&lt;id&gt;.json for a pull request. See docs/presets.md.</span>
      </header>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span>Start from</span>
          <select
            className="forge-input"
            value={baseId}
            onChange={(event) => {
              setBaseId(event.target.value);
              const base = PRESET_FILES.find((preset) => preset.id === event.target.value);
              if (base) setDraft(structuredClone(base));
            }}
          >
            {PRESET_FILES.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="id" value={draft.id} onChange={(value) => set('id', value)} />
          <Field label="Last verified (YYYY-MM-DD)" value={draft.last_verified} onChange={(value) => set('last_verified', value)} />
          <Field label="Name" value={draft.name} onChange={(value) => set('name', value)} />
          <Field label="Name in Hindi" value={draft.name_hi} onChange={(value) => set('name_hi', value)} lang="hi" />
          <Field label="Summary" value={draft.summary} onChange={(value) => set('summary', value)} />
          <Field label="Summary in Hindi" value={draft.summary_hi} onChange={(value) => set('summary_hi', value)} lang="hi" />
          <label className="space-y-1 text-sm">
            <span>Minutes</span>
            <input className="forge-input" type="number" min={1} max={60} value={draft.duration_minutes} onChange={(event) => set('duration_minutes', Number(event.target.value))} />
          </label>
          <label className="space-y-1 text-sm">
            <span>Pass metric</span>
            <select className="forge-input" value={draft.pass_metric} onChange={(event) => set('pass_metric', event.target.value as PresetJson['pass_metric'])}>
              <option value="netWpm">Net WPM</option>
              <option value="grossWpm">Gross WPM</option>
              <option value="kdph">Key depressions per hour</option>
              <option value="rrb">WPM by the railway rule</option>
              <option value="none">No pass mark</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>Pass threshold</span>
            <input className="forge-input" type="number" min={0} value={draft.pass_threshold} onChange={(event) => set('pass_threshold', Number(event.target.value))} />
          </label>
          <label className="space-y-1 text-sm">
            <span>Max error % (empty for none)</span>
            <input
              className="forge-input"
              type="number"
              min={0}
              max={100}
              value={draft.max_error_percent ?? ''}
              onChange={(event) => set('max_error_percent', event.target.value === '' ? undefined : Number(event.target.value))}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Rule set</span>
            <select className="forge-input" value={draft.rule_set} onChange={(event) => set('rule_set', event.target.value)}>
              {KNOWN_RULES.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>Passage scrolling</span>
            <select className="forge-input" value={draft.scroll} onChange={(event) => set('scroll', event.target.value as PresetJson['scroll'])}>
              <option value="auto-line">Line by line</option>
              <option value="smooth">Smooth</option>
              <option value="none">Fixed</option>
            </select>
          </label>
          <label className="space-y-1 text-sm">
            <span>Numerals</span>
            <select className="forge-input" value={draft.numerals} onChange={(event) => set('numerals', event.target.value as PresetJson['numerals'])}>
              <option value="devanagari">Devanagari (१२३)</option>
              <option value="latin">Latin (123)</option>
            </select>
          </label>
          <div className="space-y-1 text-sm">
            <span>Options</span>
            <label className="hx-toggle">
              <input type="checkbox" checked={draft.backspace_allowed} onChange={(event) => set('backspace_allowed', event.target.checked)} />
              <span>Backspace allowed</span>
            </label>
            <label className="hx-toggle">
              <input type="checkbox" checked={draft.highlight_current_word} onChange={(event) => set('highlight_current_word', event.target.checked)} />
              <span>Highlight the current word</span>
            </label>
          </div>
          <fieldset className="space-y-1 text-sm sm:col-span-2">
            <legend>Layouts (first is preselected)</legend>
            <div className="flex flex-wrap gap-x-4">
              {hindiLayouts.map((layout) => (
                <label key={layout.id} className="hx-toggle">
                  <input
                    type="checkbox"
                    checked={draft.layouts.includes(layout.id)}
                    onChange={(event) => set('layouts', event.target.checked ? [...draft.layouts, layout.id] : draft.layouts.filter((id) => id !== layout.id))}
                  />
                  <span>{layout.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Field label="Source (who says so)" value={draft.source} onChange={(value) => set('source', value)} wide />
          <Field label="Source URL" value={draft.source_url} onChange={(value) => set('source_url', value)} wide />
        </div>
        <div className="min-w-0 space-y-3">
          {problems.length ? (
            <ul className="hx-notice block space-y-1" data-tone="bad">
              {problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm" style={{ color: 'hsl(var(--ui-success))' }}>
              This preset is valid.
            </p>
          )}
          <pre tabIndex={0} role="region" aria-label="Preset file" className="max-h-[32rem] max-w-full overflow-auto rounded-md border border-border bg-background p-3 text-xs leading-relaxed">{json}</pre>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="forge-button" disabled={problems.length > 0} onClick={download}>
              Download {draft.id}.json
            </button>
            <button
              type="button"
              className="forge-button-secondary"
              disabled={problems.length > 0}
              onClick={() => void navigator.clipboard?.writeText(json).then(() => setCopied(true))}
            >
              {copied ? 'Copied' : 'Copy JSON'}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Field({ label, value, onChange, lang, wide }: { label: string; value: string; onChange: (value: string) => void; lang?: string; wide?: boolean }) {
  return (
    <label className={`space-y-1 text-sm${wide ? ' sm:col-span-2' : ''}`}>
      <span>{label}</span>
      <input className="forge-input" value={value ?? ''} lang={lang} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
