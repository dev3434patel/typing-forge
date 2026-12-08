import { describe, expect, it } from 'vitest';
import { validateAuthFields, validateUsername } from '../form-validation';

describe('validateAuthFields', () => {
  it('accepts ordinary addresses and flags malformed ones', () => {
    for (const ok of ['a@b.co', 'first.last+tag@sub.example.org', "o'neil@example.ie"]) {
      expect(validateAuthFields(ok, 'x').email).toBeUndefined();
    }
    for (const bad of ['', 'plain', 'a@b', 'a b@c.com', '.a@b.com', 'a..b@c.com', 'a@.com']) {
      expect(validateAuthFields(bad, 'x').email).toBe('Please enter a valid email address');
    }
  });
  it('requires a password up to 128 characters', () => {
    expect(validateAuthFields('a@b.co', '').password).toBe('Enter your password');
    expect(validateAuthFields('a@b.co', 'x'.repeat(129)).password).toMatch(/at most 128/);
    expect(validateAuthFields('a@b.co', 'x'.repeat(128))).toEqual({});
  });
});

describe('validateUsername', () => {
  it('matches the server handle rule', () => {
    expect(validateUsername('ab')).toMatch(/at least 3/);
    expect(validateUsername('a'.repeat(25))).toMatch(/at most 24/);
    expect(validateUsername('9lives')).toMatch(/beginning with a letter/);
    expect(validateUsername('Dev')).toMatch(/lowercase/);
    expect(validateUsername('dev_34')).toBeNull();
  });
});
