// `grep -rE "https?://" dist/` with an explicit allowlist. Every allowed match is a
// string literal inside bundled library code that is never requested at runtime
// (XML namespaces, error-message links). Anything else fails the check.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const DIST = new URL('../dist/', import.meta.url).pathname

const ALLOWED = [
  [/^http:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1998\/Math\/MathML|XML\/1998\/namespace)$/, 'XML namespace identifier (React DOM / icon.svg), not fetched'],
  [/^https:\/\/react\.dev\/errors\/$/, 'React production error-decoder link, only text in a thrown error message'],
  [/^http:\/\/bit\.ly\/2kdckMn$/, 'Dexie PrematureCommit error message text'],
  [/^https:\/\/tinyurl\.com\/y2uuvskb$/, 'Dexie MissingAPI error message text'],
  [/^https:\/\/bit\.ly\/wb-precache$/, 'Workbox console.warn text for revision-less precache entries'],
]

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

let bad = 0
const seen = new Set()
for (const p of walk(DIST)) {
  const text = readFileSync(p, 'utf8')
  for (const m of text.matchAll(/https?:\/\/[A-Za-z0-9._~:/?#@!$&*+,;=%-]+/g)) {
    const rule = ALLOWED.find(([re]) => re.test(m[0]))
    const file = relative(DIST, p).split(sep).join('/')
    const key = `${file} ${m[0]}`
    if (seen.has(key)) continue
    seen.add(key)
    if (rule) console.log(`allowed  ${file}: ${m[0]}  (${rule[1]})`)
    else {
      console.error(`FORBIDDEN ${file}: ${m[0]}`)
      bad++
    }
  }
}
if (bad) {
  console.error(`FAIL: ${bad} unrecognised URL(s) in dist/`)
  process.exit(1)
}
console.log('OK: no unrecognised URLs in dist/')
