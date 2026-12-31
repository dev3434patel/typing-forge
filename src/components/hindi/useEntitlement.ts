import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { getEntitlement } from '@/services/hindi-api';
import { isBackendConfigured } from '@/services/php-api';

/** Pro is given to an account on the server. Without one nobody can get it, so the pages do not mention it. */
export const PRO_OFFERED = isBackendConfigured;

/**
 * Whether the signed-in account has Hindi Pro. Guests, frontend-only builds and offline visitors get
 * the free tier; nothing is cached across accounts.
 */
export function useHindiPro(): { pro: boolean; signedIn: boolean; validUntil: string | null } {
  const { user } = useAuth();
  const [state, setState] = useState<{ owner: string | null; pro: boolean; validUntil: string | null }>({ owner: null, pro: false, validUntil: null });
  useEffect(() => {
    if (!user) return undefined;
    let live = true;
    void getEntitlement().then((result) => {
      if (!live) return;
      setState(result.ok ? { owner: user.id, pro: result.value.pro, validUntil: result.value.validUntil } : { owner: user.id, pro: false, validUntil: null });
    });
    return () => {
      live = false;
    };
  }, [user]);
  const current = user && state.owner === user.id;
  return { pro: Boolean(current && state.pro), signedIn: Boolean(user), validUntil: current ? state.validUntil : null };
}
