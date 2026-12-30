import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { lazy } from '@/common/part';
import { signedInAs, watchMemory } from '@/account/memory';
import { useAuth } from '@/hooks/useAuth';
import { useAccountLang } from '@/lib/account-lang';
import { onOpenAccount, WEB_ACCOUNT } from '@/lib/shared-account';
import { authService } from '@/services/php-api';

function Lost({ open }: { open: boolean }) {
  const hi = useAccountLang() === 'hi';
  return open
    ? <p role="alert" className="panel fixed inset-x-4 bottom-4 z-50 mx-auto w-fit p-4 text-sm">{hi ? 'अकाउंट की विंडो नहीं खुल सकी। अपना इंटरनेट जाँचें और यह पेज फिर खोलें।' : 'The account window did not load. Check your internet and open this page again.'}</p>
    : null;
}
const Window = lazy<typeof import('./SparowAccountWindow').default>(() => (WEB_ACCOUNT ? import('./SparowAccountWeb') : import('./SparowAccountWindow')).catch(() => ({ default: Lost })));

/** The one account window of the app. It loads when somebody is signed in or opens it, and stays while pages change. */
export default function SparowAccount() {
  const { user } = useAuth();
  const email = useSyncExternalStore(watchMemory, signedInAs, () => '');
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  if ((email || open) && !used) setUsed(true);
  useEffect(() => onOpenAccount(() => setOpen(true)), []);
  // Whoever signed in or out in the window is now the owner of this workspace as well.
  const before = useRef(email);
  useEffect(() => {
    if (before.current === email) return;
    before.current = email;
    if (!WEB_ACCOUNT) void authService.refresh().catch(() => undefined);
  }, [email]);
  return used ? <Suspense fallback={null}><Window owner={user?.id ?? ''} open={open} show={setOpen} /></Suspense> : null;
}
