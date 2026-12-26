import { createPortal } from 'react-dom';
import Account from '@/account/Account';
import { tell } from '@/account/memory';
import '@/account/button.css';
import { webProduct } from '@/account-items-web';
import { getUiLocale } from '@/i18n';
import './sparow-account.css';

/** The account window of a site without a database of its own: the account keeps a copy of the guest's work in this browser. */
export default function SparowAccountWeb({ open, show }: { owner: string; open: boolean; show: (open: boolean) => void }) {
  return <Account portal={createPortal} product={webProduct} lang={getUiLocale() === 'hi' ? 'hi' : 'en'} open={open} show={show} changed={tell} />;
}
