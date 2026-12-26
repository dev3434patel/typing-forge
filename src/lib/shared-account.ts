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
export const OPEN_ACCOUNT = 'sparow:account';
export const openAccount = () => { window.dispatchEvent(new Event(OPEN_ACCOUNT)); };
/** This installation has ended the sign-in itself, after deleting what it kept. The window then says nothing about it. */
export const ACCOUNT_ENDED = 'sparow:ended';
