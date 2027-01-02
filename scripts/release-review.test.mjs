import { describe, expect, it } from 'vitest'
import { added, careFor, checksOf, leftOut, secretsIn } from './release-review.mjs'

describe('the release review', () => {
  // Put together here, so that the review does not find them in its own test.
  const x = (n) => 'aB3dE6gH9k'.repeat(5).slice(0, n)
  it('finds real secrets, and says only what kind they are', () => {
    for (const [kind, line] of [
      ['GitHub token', `const t = "${'gh' + 'p_'}${x(36)}"`], ['AWS key', `${'AK' + 'IA'}ABCDEFGHIJKLMNOP`], ['Google API key', `${'AI' + 'za'}${x(35)}`],
      ['live payment key', `${'rzp_' + 'live_'}${x(14)}`], ['private key', `-----BEGIN RSA ${'PRIVATE'} KEY-----`], ['password in an address', `${'mysql:/' + '/'}root:${x(9)}@db.host/app`],
    ]) { expect(secretsIn(line), kind).toEqual([kind]); expect(JSON.stringify(secretsIn(line))).not.toContain(x(9)) }
  })
  it('finds a password that was just written into the code, but not names, settings and examples', () => {
    expect(secretsIn(`password === '${'Blue'}@2031'`, true)).toHaveLength(1)
    expect(secretsIn(`"${'api_key'}": "${x(20)}"`, true)).toHaveLength(1)
    for (const fine of ["password: 'wrong-password1-test'", 'const password = process.env.PASSWORD_2', "secret: getenv('APP_SECRET1')", "label = 'Password'", "type='password' id='p12345678'", 'postgres://app:$PASS@localhost/db', "const password = ''"]) expect(secretsIn(fine, true), fine).toEqual([])
    expect(secretsIn(`password = '${'Blue'}@2031' // release-review: ok`, true)).toEqual([])
  })
  it('reads the new lines of a change with their numbers', () => {
    const diff = ['diff --git a/a.ts b/a.ts', '--- a/a.ts', '+++ b/a.ts', '@@ -3 +3,2 @@ x', '-old', '+new', '+++ plus', '@@ -9,0 +11 @@', '+last', 'diff --git a/b.ts b/b.ts', '--- /dev/null', '+++ b/b.ts', '@@ -0,0 +1 @@', '+first'].join('\n')
    expect(added(diff)).toEqual([{ file: 'a.ts', n: 3, text: 'new' }, { file: 'a.ts', n: 4, text: '++ plus' }, { file: 'a.ts', n: 11, text: 'last' }, { file: 'b.ts', n: 1, text: 'first' }])
  })
  it('points at the places that need care', () => {
    expect(careFor(['src/App.tsx'])).toEqual([])
    expect(careFor(['db/migrations/007.sql', 'public/.htaccess', 'src/app/api/links/route.ts']).map((c) => c.files[0])).toEqual(['db/migrations/007.sql', 'src/app/api/links/route.ts', 'public/.htaccess'])
  })
  it('runs the checks a project has, each once', () => {
    expect(checksOf({ dev: '', test: 'vitest', 'test:run': 'vitest run', lint: '', build: '', 'check:bundle': '' })).toEqual(['lint', 'build', 'test:run', 'check:bundle'])
    expect(checksOf({ 'test:php': '', 'test:race-php': '', 'test:php-http': '' })).toEqual(['test:php', 'test:race-php'])
    expect(checksOf({ build: '', e2e: '', 'test:browser': '' })).toEqual(['build', 'test:browser'])
    expect(checksOf({ build: '', e2e: '', 'test:browser': '' }, { browser: true })).toEqual(['build', 'test:browser', 'e2e'])
    const invite = { build: '', test: '', 'test:browser': '', 'test:layout': '', 'test:paid': '', 'test:ui': '' }
    expect(leftOut(invite, checksOf(invite))).toEqual(['test:layout', 'test:paid'])
    expect(leftOut(invite, checksOf(invite, { browser: true }))).toEqual(['test:paid'])
    expect(checksOf({ typecheck: '', test: '', build: '' }, { build: false })).toEqual(['typecheck', 'test'])
  })
})
