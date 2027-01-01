#!/usr/bin/env node
/**
 * Everything that has to be true before a change goes live, in one command: npm run review
 *
 * It shows what changed against main, looks for secrets and known holes, then runs the checks this project has.
 * It changes nothing, sends nothing and never puts anything live. The same file is in every Sparow project.
 *
 *   --quick        only the change and the secrets, a few seconds
 *   --no-build     everything but the build and its size check
 *   --browser      also the long browser tests (e2e), where a project has them
 *   --base <ref>   compare with something other than origin/main
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/** What a secret looks like. The first list is certain, the second only counts in lines that are new. */
const certain = [
  ['private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{50,})/],
  ['AWS key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['Google API key', /\bAIza[A-Za-z0-9_-]{35}/],
  ['AI service key', /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/],
  ['Slack token', /\bxox[abprs]-[A-Za-z0-9-]{20,}/],
  ['live payment key', /\b(?:rzp|sk|rk)_live_[A-Za-z0-9]{10,}/],
  ['password in an address', /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp|smtp|ftp):\/\/[^\s:/@'"`$]+:(?!password@|pass@|secret@|test@|postgres@)[^\s@'"`${}<>]{6,}@/],
]
const likely = [['password or key in the code', /(?:passw(?:or)?d|passwd|secret|api[_-]?key|access[_-]?token|private[_-]?key)\w*['"]?\s*(?:[:=]|===?)\s*(['"`])(?=[^'"`\s]*\d)(?=[^'"`\s]*[A-Za-z])[^'"`\s${}<>]{8,}\1/i]]
/** Made-up values, as they stand in tests and examples. */
const madeUp = /test|example|dummy|sample|placeholder|change|your|fake|local|xxxx|1234|demo/i

/** The kinds of secret in a line. The value itself is never given back, so it cannot end up in a log. */
export function secretsIn(line, isNew = false) {
  if (line.includes('release-review: ok')) return []
  const found = certain.filter(([, re]) => re.test(line)).map(([kind]) => kind)
  if (isNew) for (const [kind, re] of likely) { const m = re.exec(line); if (m && !madeUp.test(m[0].slice(m[0].search(/['"`][^'"`]*['"`]$/)))) found.push(kind) }
  return found
}

/** The added lines of a diff, with their file and number. */
export function added(diff) {
  const out = []
  let file = '', n = 0, left = 0, right = 0
  for (const line of diff.split('\n')) {
    const head = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line)
    if (head) { left = Number(head[1] ?? 1); n = Number(head[2]); right = Number(head[3] ?? 1); continue }
    if (left <= 0 && right <= 0) { if (line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '').trim(); continue }
    if (line.startsWith('+')) { out.push({ file, n: n++, text: line.slice(1) }); right-- }
    else if (line.startsWith('-')) left--
    else if (!line.startsWith('\\')) { n++; left--; right-- }
  }
  return out
}

/** Places where a fault hurts more than elsewhere, and what to look at there. */
const care = [
  [/(^|\/)(migrations?\/|schema\.sql)/, 'database: only adds, runs before the new code starts, and has a way back'],
  [/\.php$|(^|\/)(server|api)\/|(^|\/)route\.ts$/, 'server: who may read or change this record? Limits, input size, origin'],
  [/(^|\/)(account|auth|session|login)/i, 'login and saved work: one person never sees the work of another'],
  [/\.htaccess$|vercel\.json$|(^|\/)next\.config|_headers$/, 'headers and redirects: open a page, a 404 and a picture afterwards'],
  [/(^|\/)(sw|service-worker)\.[jt]s$/, 'service worker: an old one must still be able to fetch the new one'],
  [/(^|\/)package(-lock)?\.json$/, 'packages: is each new one needed, and where does it come from?'],
  [/robots|sitemap|ads\.txt|noindex/, 'search engines and ads: no page may vanish from Google by mistake'],
]
export const careFor = (files) => care.map(([re, why]) => ({ why, files: files.filter((f) => re.test(f)) })).filter((x) => x.files.length)

/** Long browser tests. Not the window of Playwright, and not the paid links, which need a build of their own. */
const LONG = /^(e2e(:.+)?|test:(e2e|layout|contacts))$/
/** The checks of this project, from its package.json. The build comes before the tests, because some tests read the built pages. */
export function checksOf(scripts, { build = true, browser = false } = {}) {
  const has = (...names) => names.filter((n) => scripts[n] !== undefined).slice(0, 1), all = (re) => Object.keys(scripts).filter((n) => re.test(n))
  return [
    ...has('typecheck'), ...has('lint'), ...(build ? has('build') : []), ...has('test:run', 'test'), ...all(/^test:(.+-)?php$/), ...has('test:server'), ...has('check:docs'),
    ...(build ? [...has('check:dist', 'check:build', 'check:bundle'), ...has('validate'), ...has('test:browser'), ...(browser ? all(LONG) : [])] : []),
  ]
}
/** Tests and checks of this project that a run leaves out, so that nobody believes they passed. */
export const leftOut = (scripts, ran) => Object.keys(scripts).filter((n) => /^(test|e2e|check)(:|$)/.test(n) && !ran.includes(n) && !/^check$|:ui$|coverage/.test(n) && !(n === 'test' && ran.includes('test:run')))

const git = (...args) => { const r = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 29 }); return r.status === 0 ? r.stdout : null }
const list = (text) => (text ?? '').split('\0').filter(Boolean)
const isText = (file) => !/\.(png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|pdf|zip|bin|wasm|mp[34]|webm|glb)$|(^|\/)package-lock\.json$|\.min\.js$/i.test(file)

function main(args) {
  const quick = args.includes('--quick'), build = !quick && !args.includes('--no-build')
  const wanted = args.includes('--base') ? [args[args.indexOf('--base') + 1]] : ['origin/main', 'main']
  const base = wanted.find((ref) => ref && git('rev-parse', '--verify', '--quiet', `${ref}^{commit}`) !== null)
  const logs = mkdtempSync(join(tmpdir(), 'review-')), results = []
  const say = (ok, name, text = '') => { results.push({ ok, name }); console.log(`${ok === true ? 'ok  ' : ok === false ? 'FAIL' : 'look'}  ${name}${text ? `: ${text}` : ''}`) }

  // 1. What changed, files that are not added to git yet included.
  if (!base) say(false, 'change', `cannot find ${wanted.join(' or ')}; run "git fetch origin main"`)
  const from = base ? (git('merge-base', base, 'HEAD') ?? base).trim() : 'HEAD'
  const fresh = list(git('ls-files', '-z', '--others', '--exclude-standard'))
  const files = [...new Set([...list(git('diff', '-z', '--name-only', from)), ...fresh])]
  console.log(`\n${files.length} changed files against ${base ?? 'HEAD'}`)
  for (const { why, files: where } of careFor(files)) console.log(`look  ${why}\n      ${where.slice(0, 6).join(', ')}${where.length > 6 ? ` and ${where.length - 6} more` : ''}`)
  console.log('')

  // 2. Secrets. Certain ones anywhere in the project, likely ones in what is new.
  const hits = []
  const tracked = list(git('ls-files', '-z')).filter((f) => existsSync(f) && statSync(f).isFile())
  for (const file of [...tracked, ...fresh].filter((f) => isText(f) && statSync(f).size < 4e6)) readFileSync(file, 'utf8').split('\n').forEach((line, i) => { for (const kind of secretsIn(line)) hits.push(`${file}:${i + 1} ${kind}`) })
  const lines = [...added(git('diff', '--unified=0', '--no-color', '--no-ext-diff', from) ?? ''), ...fresh.filter(isText).flatMap((file) => readFileSync(file, 'utf8').split('\n').map((text, i) => ({ file, n: i + 1, text })))]
  for (const { file, n, text } of lines) if (isText(file)) for (const kind of secretsIn(text, true)) hits.push(`${file}:${n} ${kind}`)
  for (const file of tracked) if (/(^|\/)\.env(\.|$)/.test(file) && !/example|sample|template/.test(file)) hits.push(`${file} settings file in git`)
  const secrets = [...new Set(hits)]
  say(!secrets.length, 'secrets', secrets.length ? `\n      ${secrets.join('\n      ')}\n      Take it out and change it at its service: it stays in the history of git.` : 'none found')

  // 3. Known holes in packages.
  if (!quick && existsSync('package-lock.json')) {
    const r = spawnSync('npm', ['audit', '--json'], { encoding: 'utf8', maxBuffer: 1 << 28, shell: process.platform === 'win32' })
    let found = null
    try { found = JSON.parse(r.stdout).metadata.vulnerabilities } catch { /* No internet, or a registry without this list. */ }
    if (!found) say(null, 'packages', 'could not ask npm for known holes')
    else { const bad = found.info + found.low + found.moderate + found.high + found.critical; say(bad === 0, 'packages', bad ? `${found.critical} critical, ${found.high} high, ${found.moderate} moderate, ${found.low + found.info} low. Try "npm audit fix".` : 'no known holes') }
  }

  // 4. The checks of the project.
  const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts ?? {}, browser = args.includes('--browser')
  if (!quick) for (const name of checksOf(scripts, { build, browser })) {
    // Some PHP tests write their report into the project: afterwards the project looks as it did before.
    const edited = () => list(git('diff', '-z', '--name-only')), unknown = () => list(git('ls-files', '-z', '--others', '--exclude-standard', '--', 'audit'))
    const before = new Set([...edited(), ...unknown()])
    const t = Date.now(), log = join(logs, `${name.replace(/\W/g, '-')}.log`)
    const r = spawnSync('npm', ['run', name], { encoding: 'utf8', maxBuffer: 1 << 29, shell: process.platform === 'win32', env: { ...process.env, CI: '1' } })
    const text = `${r.stdout ?? ''}${r.stderr ?? ''}`
    writeFileSync(log, text)
    if (/php$/.test(name)) {
      for (const file of edited()) if (!before.has(file)) git('checkout', '--', file)
      for (const file of unknown()) if (!before.has(file)) rmSync(file)
    }
    say(r.status === 0, name, `${Math.round((Date.now() - t) / 1000)} s${r.status === 0 ? '' : `, all of it in ${log}\n${text.trimEnd().split('\n').slice(-15).map((l) => `      ${l}`).join('\n')}`}`)
  }

  const rest = leftOut(scripts, quick ? [] : checksOf(scripts, { build, browser }))
  if (!quick && rest.length) say(null, 'not run', `${rest.join(', ')}${!browser && rest.some((n) => LONG.test(n)) ? '. Add --browser for the long browser tests.' : ''}`)

  const failed = results.filter((r) => r.ok === false)
  console.log(failed.length ? `\nNot ready: ${failed.map((r) => r.name).join(', ')}` : `\nReady for a person to look at${quick ? ' (only the quick part ran)' : ''}. Nothing was put live.`)
  return failed.length ? 1 : 0
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.argv.slice(2))
