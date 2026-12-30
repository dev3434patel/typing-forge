import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import Account from '@/account/Account';
import { theSync } from '@/account/desk';
import { tell } from '@/account/memory';
import type { Item } from '@/account/types';
import '@/account/button.css';
import { product } from '@/account-items';
import { useAccountLang } from '@/lib/account-lang';
import { ACCOUNT_ENDED } from '@/lib/shared-account';
import { sessionRepository } from '@/services/session-repository';
import './sparow-account.css';

const WAITING = ['queued', 'syncing', 'retryable-error', 'auth-required'];

/**
 * "Sign out and remove the work from this device" also means the copy of the account's sessions in this browser.
 * Nothing of it is saved from here, because the server has it already. Results that still wait to be sent stay.
 */
function deviceCopy(owner: { id: string }): Item {
  return {
    name: 'sessions',
    read: async () => null,
    write: async (raw) => {
      if (raw !== null || !owner.id) return;
      if ((await sessionRepository.list(owner.id)).some((row) => WAITING.includes(row.state))) return;
      await sessionRepository.clear(owner.id).catch(() => undefined);
    },
  };
}

export default function SparowAccountWindow({ owner, open, show }: { owner: string; open: boolean; show: (open: boolean) => void }) {
  const [last] = useState(() => ({ id: owner }));
  const [all] = useState(() => ({ ...product, items: [...product.items, deviceCopy(last)], desk: async () => ({ desk: (await import('@/account-desk')).deskOf(() => last.id || 'guest') }) }));
  // Signing out is known here a moment before the window has cleaned up.
  useEffect(() => { if (owner) last.id = owner; }, [owner, last]);
  useEffect(() => {
    const ended = () => { const sync = theSync(all); sync.left = true; void sync.start(); };
    window.addEventListener(ACCOUNT_ENDED, ended);
    return () => window.removeEventListener(ACCOUNT_ENDED, ended);
  }, [all]);
  const lang = useAccountLang();
  return <Account portal={createPortal} product={all} lang={lang} open={open} show={show} changed={tell} />;
}
