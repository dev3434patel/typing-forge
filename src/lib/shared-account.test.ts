import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { onOpenAccount, openAccount } from './shared-account';

describe('asking for the account window', () => {
  beforeAll(() => { vi.stubGlobal('window', new EventTarget()); });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('opens at once when "Sign in" was pressed before the window had loaded, and only once', () => {
    openAccount();
    const show = vi.fn();
    const stop = onOpenAccount(show);
    expect(show).toHaveBeenCalledTimes(1);
    stop();
    const later = vi.fn();
    onOpenAccount(later)();
    expect(later).not.toHaveBeenCalled();
  });

  it('opens on every press while the window is there', () => {
    const show = vi.fn();
    const stop = onOpenAccount(show);
    expect(show).not.toHaveBeenCalled();
    openAccount();
    openAccount();
    expect(show).toHaveBeenCalledTimes(2);
    stop();
  });
});
