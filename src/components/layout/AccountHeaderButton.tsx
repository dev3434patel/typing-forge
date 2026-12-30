import { useSyncExternalStore } from 'react';
import { User } from 'lucide-react';
import { signedInAs, watchMemory } from '@/account/memory';
import { useAccountLang } from '@/lib/account-lang';
import { openAccount } from '@/lib/shared-account';

/** Opens the window of the shared account. */
export function AccountHeaderButton() {
  const hi = useAccountLang() === 'hi';
  const label = useSyncExternalStore(watchMemory, signedInAs, () => '') ? (hi ? 'अकाउंट' : 'Account') : hi ? 'साइन इन' : 'Sign in';
  return (
    <button aria-label={label} aria-haspopup="dialog" className="forge-button-secondary !px-3" onClick={openAccount}>
      <User size={16} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
