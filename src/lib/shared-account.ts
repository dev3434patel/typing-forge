import { FRONTEND_ONLY } from './deployment';

/**
 * Sign in through the Sparow account that all Sparow sites share, instead of this installation's own accounts.
 * Off unless the build says VITE_ACCOUNT=on. What the server needs for it: docs/SHARED_ACCOUNT.md.
 */
export const SHARED_ACCOUNT = import.meta.env.VITE_ACCOUNT === 'on';
/**
 * The same on a site without PHP and a database of its own. Nobody is a `user` there: the work stays the guest's in this
 * browser, and the account keeps a copy of it.
 */
export const WEB_ACCOUNT = SHARED_ACCOUNT && FRONTEND_ONLY;
const OPEN_ACCOUNT = 'sparow:account';
let asked = false;
export const openAccount = () => { asked = true; window.dispatchEvent(new Event(OPEN_ACCOUNT)); };
/** Runs `show` whenever the window is asked for, and at once if that was before the window's code had loaded. */
export function onOpenAccount(show: () => void): () => void {
  const heard = () => { asked = false; show(); };
  window.addEventListener(OPEN_ACCOUNT, heard);
  if (asked) heard();
  return () => window.removeEventListener(OPEN_ACCOUNT, heard);
}
/** This installation has ended the sign-in itself, after deleting what it kept. The window then says nothing about it. */
export const ACCOUNT_ENDED = 'sparow:ended';
