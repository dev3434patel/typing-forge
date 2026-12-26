import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { signedInAs, watchMemory } from '@/account/memory';
import '@/account/touched';
import { useAuth } from '@/hooks/useAuth';
import { OPEN_ACCOUNT, WEB_ACCOUNT } from '@/lib/shared-account';
import { authService } from '@/services/php-api';

const Lost = ({ open }: { open: boolean }) => open
  ? <p role="alert" className="panel fixed inset-x-4 bottom-4 z-50 mx-auto w-fit p-4 text-sm">The account window did not load. Check your internet and open this page again.</p>
  : null;
const Window = lazy<typeof import('./SparowAccountWindow').default>(() => (WEB_ACCOUNT ? import('./SparowAccountWeb') : import('./SparowAccountWindow')).catch(() => ({ default: Lost })));

/** The one account window of the app. It loads when somebody is signed in or opens it, and stays while pages change. */
export default function SparowAccount() {
  const { user } = useAuth();
  const email = useSyncExternalStore(watchMemory, signedInAs, () => '');
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  if ((email || open) && !used) setUsed(true);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN_ACCOUNT, show);
    return () => window.removeEventListener(OPEN_ACCOUNT, show);
  }, []);
  // Whoever signed in or out in the window is now the owner of this workspace as well.
  const before = useRef(email);
  useEffect(() => {
    if (before.current === email) return;
    before.current = email;
    if (!WEB_ACCOUNT) void authService.refresh().catch(() => undefined);
  }, [email]);
  return used ? <Suspense fallback={null}><Window owner={user?.id ?? ''} open={open} show={setOpen} /></Suspense> : null;
}
