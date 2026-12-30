import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TypingArea } from '@/components/typing/TypingArea';
import { useSessionHistory, useTestResults } from '@/hooks/useTestResults';
import type { SessionConfig, SessionResult } from '@/lib/typing-core/types';
import { usePreferences } from '@/contexts/PreferencesContext';
import { courseAssessmentForRecord, getCourseLesson } from '@/lib/typing-course';
import { assessPlacementRecords, placementConfiguration, placementPartFromResult, practiceConfiguration } from '@/domain/training/placement';
import { TRAINING_FINGERS, FINGER_NAMES } from '@/domain/training/finger-map';
import { trainingConfidence, type DrillKind, type KeyConfidence } from '@/domain/training/generator';
import { analyticsDashboard } from '@/domain/analytics/dashboard';
import { getAllCharacterStats, getUnlockedLetters } from '@/lib/keybr-engine';
import { assessPracticeGoal } from '@/domain/training/practice-goal';
import { SessionInsightsPanel } from './SessionInsightsPanel';
import type { SkillMap } from '@/domain/progression/types';
import { trainingProblemFocus } from '@/domain/training/skill-focus';
import { buildSkillModel, weakFocus } from '@/domain/skill-model/model';

const kinds: Array<[DrillKind, string]> = [['home-row', 'Home-row patterns'], ['keys', 'Phonetic key drills'], ['words', 'Original word drills'], ['sentences', 'Sentence rhythm'], ['code', 'Code symbols'], ['numbers', 'Numbers and symbols'], ['problem-keys', 'Measured problem keys']];
const fingerColors = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#FFFFFF', '#0072B2', '#D55E00', '#CC79A7', '#999999'];
export function TrainingStudio({ owner, lessonId, focusKeys }: { owner: string; lessonId?: string; focusKeys?: readonly string[] }) {
  const { preferences } = usePreferences();
  const history = useSessionHistory();
  const { saveSession } = useTestResults();
  const [kind, setKind] = useState<DrillKind>('keys');
  const [adaptiveRevision, setAdaptiveRevision] = useState(0), [useIntroduced, setUseIntroduced] = useState(false), [alphabetSize, setAlphabetSize] = useState(8);
  const [configuration, setConfiguration] = useState<SessionConfig | null>(null);
  const [result, setResult] = useState<SessionResult | null>(null);
  const [placementStage, setPlacementStage] = useState<number | null>(null);
  const [placementRun, setPlacementRun] = useState('');
  const [saving, setSaving] = useState(false), [saveError, setSaveError] = useState('');
  const [showDetails, setShowDetails] = useState(false);
  const [skillEvidence, setSkillEvidence] = useState<{ owner: string; layout: string; map: SkillMap } | null>(null);
  const placement = useMemo(() => assessPlacementRecords(history.records, owner), [history.records, owner]);
  const reviews = useMemo(() => analyticsDashboard(history.records, owner, Date.now(), { language: 'en', layout: preferences.layout, inputMethod: 'keyboard' }).reviews.map(item => item.key), [history.records, owner, preferences.layout]);
  useEffect(() => {
    const refresh = (event: Event) => { if ((event as CustomEvent<{ owner: string }>).detail?.owner === owner) setAdaptiveRevision(value => value + 1); };
    window.addEventListener('typingforge:learning-updated', refresh); return () => window.removeEventListener('typingforge:learning-updated', refresh);
  }, [owner]);
  useEffect(() => {
    let cancelled = false, sequence = 0;
    const refresh = async () => {
      const request = ++sequence;
      try {
        const { readProgression } = await import('@/services/progression-storage');
        const stored = await readProgression(owner), map = stored.profile.skillMaps[`en|${preferences.layout}|keyboard|prose`];
        if (!cancelled && request === sequence) setSkillEvidence(map ? { owner, layout: preferences.layout, map } : null);
      } catch { if (!cancelled && request === sequence) setSkillEvidence(null); }
    };
    const updated = (event: Event) => { if ((event as CustomEvent<string>).detail === owner) void refresh(); };
    void refresh(); window.addEventListener('sparowtype:progression', updated);
    return () => { cancelled = true; window.removeEventListener('sparowtype:progression', updated); };
  }, [owner, preferences.layout]);
  const adaptive = useMemo(() => {
    void adaptiveRevision;
    const options = { owner, dimensions: { language: 'en', layout: preferences.layout, domain: 'prose' as const, inputMethod: 'keyboard' as const }, targetWpm: preferences.targetWpm };
    const details = getAllCharacterStats(options);
    const stats: KeyConfidence[] = details.map(item => { const n = item.recentAttempts ?? item.occurrences; return { key: item.char, n, accuracy: (item.accuracy / 100 * n + 1) / (n + 2), smoothedMs: item.avgTimeMs || null }; });
    return { stats, details, introduced: getUnlockedLetters(options), problems: weakFocus(buildSkillModel(Object.fromEntries(details.map(item => { const n = item.recentAttempts ?? item.occurrences; return [item.char, { n, correct: Math.max(0, Math.min(n, item.accuracy / 100 * n)), latencyMs: item.avgTimeMs || null }]; }))), { limit: 5 }) };
  }, [adaptiveRevision, owner, preferences.layout, preferences.targetWpm]);
  const skillMap = skillEvidence?.owner === owner && skillEvidence.layout === preferences.layout ? skillEvidence.map : null;
  const problemFocus = skillMap ? trainingProblemFocus(skillMap) : adaptive.problems;
  const practiceGoal = useMemo(() => result && placementStage === null ? assessPracticeGoal(result, history.records.filter(record => record.ownerId === owner && record.candidate).map(record => record.candidate as SessionResult), Math.max(10, (getCourseLesson(lessonId ?? '')?.targetWpm ?? 20) * .75)) : null, [result, placementStage, history.records, owner, lessonId]);
  const validPlacementPart = useMemo(() => result && placementStage !== null ? placementPartFromResult(result) : null, [result, placementStage]);
  const failedAttempts = useMemo(() => lessonId ? history.records.map(record => courseAssessmentForRecord(record, owner)).filter(assessment => assessment?.lessonId === lessonId && !assessment.qualifies).length : 0, [history.records, owner, lessonId]);
  const begin = (stage: number | null) => {
    setResult(null); setSaveError(''); setPlacementStage(stage); setShowDetails(false);
    const sessionId = crypto.randomUUID();
    const runId = stage === 0 ? crypto.randomUUID() : placementRun;
    if (stage !== null) setPlacementRun(runId);
    const letterKeys = kind === 'problem-keys' && problemFocus.length ? [...new Set(problemFocus.join(''))] : focusKeys?.length ? focusKeys : useIntroduced ? adaptive.introduced.slice(0, alphabetSize) : [...'abcdefghijklmnopqrstuvwxyz'];
    const weak: KeyConfidence[] = skillMap ? Object.entries(skillMap.keys).map(([key, value]) => ({ key, n: value.n, accuracy: value.accuracy, smoothedMs: value.speedMs })) : adaptive.stats;
    setConfiguration(stage !== null ? placementConfiguration(owner, sessionId, stage, runId) : practiceConfiguration({ owner, sessionId, seed: sessionId, kind, keys: kind === 'home-row' ? [...'asdfjkl;'] : kind === 'numbers' ? [...'0123456789.,:;!?'] : kind === 'code' ? [...'abcdefghijklmnopqrstuvwxyz0123456789=;(){}_+'] : letterKeys, lessonId, layout: preferences.layout, practiceAssist: true, reviewKeys: reviews, weak, focusSequences: problemFocus }));
  };
  const complete = async (value: SessionResult) => {
    if (value.ownerScope !== owner) return;
    setResult(value); setSaving(true); setSaveError('');
    try { await saveSession(value); } catch { setSaveError('This try could not be saved. Keep the page open and save again.'); } finally { setSaving(false); }
  };
  return <section className="panel p-5 sm:p-7 my-6" aria-label={lessonId ? 'Practice assist' : 'Where to start'}>
    <p className="eyebrow">{lessonId ? 'PRACTISE WITHOUT A GOAL' : 'FIND YOUR START'}</p><h2 className="text-xl font-semibold mt-2">{lessonId ? 'Practice assist' : 'Where to start'}</h2><p className="text-sm text-muted-foreground mt-3">{lessonId ? 'Practise this at your own pace. It gives no stars and does not finish the lesson.' : 'Three short tests, 2 minutes and 15 seconds together, tell you which lesson to begin with. You can skip them or repeat them, or choose any practice below. All lessons are open either way.'}</p>
    {failedAttempts >= 2 && !configuration && <p role="status" className="text-sm mt-3">Two or more tries did not reach the goal of this lesson. Practise without a clock here, with the large picture of the fingers below, and come back when you feel ready.</p>}
    {!configuration && <><div className="flex flex-wrap gap-3 items-end mt-4"><label className="text-sm">Practice type<select className="forge-input mt-2" value={kind} onChange={event => setKind(event.target.value as DrillKind)}>{kinds.map(([value, title]) => <option value={value} key={value}>{title}</option>)}</select></label><button className="forge-button-secondary" onClick={() => begin(null)}>Start free practice</button>{!lessonId && <button className="forge-button" onClick={() => begin(0)}>{placement ? 'Find my first lesson again' : 'Find my first lesson'}</button>}</div>
      <div className="flex flex-wrap gap-4 items-center mt-3"><label className="min-h-11 flex items-center gap-2 text-sm"><input type="checkbox" checked={useIntroduced} onChange={event => setUseIntroduced(event.target.checked)} /> Use only the letters I have learned so far</label><label className="text-sm">How many letters<select className="forge-input mt-2" value={alphabetSize} onChange={event => setAlphabetSize(Number(event.target.value))}>{[3, 5, 8, 12, 26].map(size => <option value={size} key={size}>Up to {size} letters</option>)}</select></label></div>
      {kind === 'problem-keys' && <p className="text-xs text-muted-foreground mt-3">{problemFocus.length ? `Measured ${skillMap ? 'skill-map keys and bigrams' : 'adaptive keys'}: ${problemFocus.join(' · ')}. Each is at least 80% likely to be below 92% accuracy or 30% slower than your typical key, ordered by the time fixing it would save.` : 'No key is clearly weak yet, so this practice uses the letters chosen above.'}</p>}
      <details className="mt-3"><summary className="min-h-11 py-2.5 cursor-pointer text-sm">Which keys are ready and which are not</summary><p className="text-xs text-muted-foreground my-2">English · {preferences.layout} · normal text. The percentage shows how close a key is to your goal in speed and accuracy. A key counts as learned after at least 20 presses in two lessons, with 97% accuracy at your goal speed, two lessons in a row. Only then does the next key come. Practice on this page does not change that.</p><div className="overflow-x-auto"><table className="w-full text-left text-xs"><caption className="sr-only">How far each key is</caption><thead><tr><th scope="col" className="p-2">Key</th><th scope="col">State</th><th scope="col">Times typed lately</th><th scope="col">How close to the goal</th><th scope="col">Lessons passed</th><th scope="col">What to practise</th></tr></thead><tbody>{adaptive.stats.map(item => { const confidence = trainingConfidence(item, 12000 / preferences.targetWpm), state = adaptive.details.find(detail => detail.char === item.key); return <tr key={item.key}><th scope="row" className="p-2 font-mono">{item.key}</th><td>{state?.assessmentState ?? 'locked'}</td><td>{item.n}</td><td>{(confidence * 100).toFixed(0)}%</td><td>{state?.masteryCheckpoints ?? 0} of 2</td><td>{!adaptive.introduced.includes(item.key) ? 'Learn the earlier keys first' : item.n < 20 ? 'Type it 20 times' : confidence < .92 ? 'Come to 92% at your goal speed' : 'Go on in the lessons of Learn'}</td></tr>; })}</tbody></table></div></details>
      <details className="mt-4"><summary className="min-h-11 py-2.5 cursor-pointer text-sm">Which finger for which key</summary><svg viewBox="0 0 540 115" className="w-full max-w-xl mt-2" role="img" aria-label="Finger reference: left little, ring, middle and index; either thumb; right index, middle, ring and little. The keyboard on the screen marks the next key while you practise.">{TRAINING_FINGERS.map((finger, index) => <g key={finger} transform={`translate(${index * 59 + 8},12)`}><rect x={10} y={index === 4 ? 35 : 5} width={32} height={index === 4 ? 38 : 65} rx={15} fill={fingerColors[index]} opacity={.6} stroke="currentColor" strokeWidth={2} /><text x={26} y={94} textAnchor="middle" fill="currentColor" fontSize={14}>{index + 1}</text></g>)}</svg><ol className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs mt-2">{TRAINING_FINGERS.map((finger, index) => <li key={finger}>{index + 1}. {FINGER_NAMES[finger]}</li>)}</ol></details></>}
    {configuration && !result && <div className="mt-5"><p className="text-xs text-muted-foreground mb-3">{placementStage === null ? 'Free practice · does not count for the lesson' : `Short test ${placementStage + 1} of 3 · 45 seconds · English, QWERTY keyboard`}</p><TypingArea key={configuration.clientSessionId} configuration={configuration} onTestComplete={value => void complete(value)} onRestart={() => begin(placementStage)} autoFocus /><button className="forge-button-secondary mt-4" onClick={() => { setConfiguration(null); setPlacementStage(null); }}>Leave practice</button></div>}
    {result && <div className="mt-5" aria-live="polite"><p className="font-medium">{placementStage === null ? 'Practice recorded' : `Short test ${placementStage + 1} ${validPlacementPart ? 'complete' : 'ended'}`}</p><p className="text-sm text-muted-foreground mt-2">{result.metrics.wpm?.toFixed(1) ?? '—'} WPM · {result.metrics.inputAccuracy?.toFixed(1) ?? '—'}% input accuracy. {saving ? 'Saving…' : saveError || 'This was practice, it does not count for the lesson.'}</p>{practiceGoal && <p className="text-sm mt-3">Your practice goal: {practiceGoal.passed ? 'met' : 'keep building'} · {practiceGoal.targetWpm.toFixed(1)} WPM with 90% accuracy · {practiceGoal.source === 'cold-start' ? 'comfortable starting target' : `5% more than usual in your last ${practiceGoal.comparableAttempts} tests of this kind`} · {practiceGoal.practiceStars} of 3 practice stars. They are not the stars of the course.</p>}{placementStage !== null && !validPlacementPart && <p className="text-sm mt-3">This test needs the full 45 seconds without a pause and at least 25 key presses. Please do it once more.</p>}{saveError && <button className="forge-button-secondary mt-3" disabled={saving} onClick={() => void complete(result)}>Retry saving</button>}<div className="flex flex-wrap gap-3 mt-4">{placementStage !== null && validPlacementPart && placementStage < 2 && <button className="forge-button" disabled={saving || !!saveError} onClick={() => begin(placementStage + 1)}>Next short test</button>}{placementStage !== null && !validPlacementPart && <button className="forge-button-secondary" disabled={saving} onClick={() => begin(placementStage)}>Repeat this short test</button>}<button className="forge-button-secondary" disabled={saving} onClick={() => { setConfiguration(null); setResult(null); setPlacementStage(null); }}>Back to practice choices</button></div><details className="mt-4" onToggle={event => setShowDetails(event.currentTarget.open)}><summary className="min-h-11 py-2.5 cursor-pointer">See keys and fingers</summary>{showDetails && <SessionInsightsPanel result={result} />}</details></div>}
    {placement && <aside className="p-4 rounded-lg bg-muted/30 mt-5"><h3 className="font-medium">Your first lesson</h3><p className="text-sm text-muted-foreground mt-2">Median {placement.wpm.toFixed(1)} WPM in 3 tests · {placement.inputAccuracy.toFixed(1)}% accuracy. This is advice for you, not a ranking and not a certificate.</p><Link className="forge-button-secondary mt-3" to={`/lessons?lesson=${encodeURIComponent(placement.recommendedLessonId)}`}>Explore {getCourseLesson(placement.recommendedLessonId)?.title}</Link></aside>}
  </section>;
}
