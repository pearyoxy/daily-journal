// Verifies that the generated service worker precaches index.html and every
// built asset (JS/CSS/icons/manifest). Run after `npm run build`.
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

const DIST = new URL('../dist/', import.meta.url).pathname

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

const sw = readFileSync(join(DIST, 'sw.js'), 'utf8')
const precached = new Set([...sw.matchAll(/\burl:"([^"]+)"/g)].map((m) => m[1]))

// sw.js is the worker itself; it is not part of its own precache list.
const files = walk(DIST)
  .map((p) => relative(DIST, p).split(sep).join('/'))
  .filter((f) => f !== 'sw.js')

const missing = files.filter((f) => !precached.has(f))
const stale = [...precached].filter((u) => !files.includes(u))
const hasIndex = precached.has('index.html')
const hasJs = files.filter((f) => f.endsWith('.js')).every((f) => precached.has(f))
const hasCss = files.filter((f) => f.endsWith('.css')).every((f) => precached.has(f))

console.log(`dist files (excluding sw.js): ${files.length}; precache entries: ${precached.size}`)
console.log(`index.html precached: ${hasIndex}; all JS: ${hasJs}; all CSS: ${hasCss}`)
if (missing.length) console.log('NOT precached:', missing)
if (stale.length) console.log('precached but missing from dist:', stale)

if (!hasIndex || missing.length || stale.length) {
  console.error('FAIL: precache manifest does not match dist/')
  process.exit(1)
}
console.log('OK: precache manifest lists every file in dist/')
