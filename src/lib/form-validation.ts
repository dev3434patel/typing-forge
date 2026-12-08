/** Tiny, dependency-free validators for the auth and profile forms (replaces zod there). */

// Same shape zod's .email() accepts for ordinary addresses: local@domain.tld, no spaces.
const EMAIL_PATTERN = /^(?!\.)(?!.*\.\.)([A-Za-z0-9_'+\-.]*)[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

export interface AuthFieldErrors {
  email?: string;
  password?: string;
}

export function validateAuthFields(email: string, password: string): AuthFieldErrors {
  const errors: AuthFieldErrors = {};
  if (!EMAIL_PATTERN.test(email)) errors.email = 'Please enter a valid email address';
  if (password.length < 1) errors.password = 'Enter your password';
  else if (password.length > 128) errors.password = 'Password must be at most 128 characters';
  return errors;
}

/** Returns an error message, or null when the handle is valid. */
export function validateUsername(username: string): string | null {
  if (username.length < 3) return 'Username must be at least 3 characters';
  if (username.length > 24) return 'Handle must be at most 24 characters';
  if (!/^[a-z][a-z0-9_]{2,23}$/.test(username)) {
    return 'Use lowercase letters, numbers and underscores, beginning with a letter';
  }
  return null;
}
