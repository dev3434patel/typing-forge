import { useSyncExternalStore } from 'react';
import { User } from 'lucide-react';
import { signedInAs, watchMemory } from '@/account/memory';
import { openAccount } from '@/lib/shared-account';

/** Opens the window of the shared account. */
export function AccountHeaderButton() {
  const label = useSyncExternalStore(watchMemory, signedInAs, () => '') ? 'Account' : 'Sign in';
  return (
    <button aria-label={label} aria-haspopup="dialog" className="forge-button-secondary !px-3" onClick={openAccount}>
      <User size={16} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
