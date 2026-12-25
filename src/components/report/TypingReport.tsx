import { useEffect, useMemo, useState } from 'react';
import { listResults, type HindiResultRecord } from '@/components/hindi/history-store';
import { useTranslation } from '@/i18n';
import { localDateKey } from '@/services/history-model';
import type { SessionRecord } from '@/services/session-repository';
import { MyReport } from './MyReport';
import { typingMetrics, typingRows } from './typing-report';

const START = { period: 'week' as const, numbers: ['time', 'tests', 'wpm', 'accuracy'], charts: ['time', 'wpm'] };
const today = () => localDateKey(Date.now());

export function TypingReport({ records, owner }: { records: readonly SessionRecord[]; owner: string }) {
  const { locale } = useTranslation();
  const lang = locale === 'hi' ? 'hi' : 'en';
  const [hindi, setHindi] = useState<HindiResultRecord[]>([]);
  // Hindi exam tests are kept by browser, not by account, so an account never shows those of somebody else.
  useEffect(() => {
    let active = true;
    setHindi([]);
    if (owner === 'guest') void listResults().then(list => { if (active) setHindi(list); }, () => undefined);
    return () => { active = false; };
  }, [owner]);
  const rows = useMemo(() => typingRows(records, hindi), [records, hindi]);
  const { metrics, note } = useMemo(() => typingMetrics(lang), [lang]);
  return <MyReport id={owner === 'guest' ? 'typing' : `typing-${owner}`} lang={lang} rows={rows} metrics={metrics} start={START} today={today} note={note} />;
}
