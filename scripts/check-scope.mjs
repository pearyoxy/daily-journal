// Verifies the built manifest, service worker and index.html all use the
// /daily-journal/ base path (the github.io origin is shared with other sites).
// Run after `npm run build`.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIST = new URL('../dist/', import.meta.url).pathname
const BASE = '/daily-journal/'
const failures = []
const check = (ok, msg) => {
  if (!ok) failures.push(msg)
}

const manifest = JSON.parse(readFileSync(join(DIST, 'manifest.webmanifest'), 'utf8'))
check(manifest.scope === BASE, `manifest.scope is ${manifest.scope}, expected ${BASE}`)
check(manifest.start_url === BASE, `manifest.start_url is ${manifest.start_url}, expected ${BASE}`)
check(manifest.id === BASE, `manifest.id is ${manifest.id}, expected ${BASE}`)
check(manifest.name === 'บันทึก' && manifest.short_name === 'บันทึก', 'manifest name/short_name must be "บันทึก"')
check(manifest.display === 'standalone', `manifest.display is ${manifest.display}`)
check(manifest.theme_color === '#4338CA', `manifest.theme_color is ${manifest.theme_color}`)
for (const icon of manifest.icons) check(existsSync(join(DIST, icon.src)), `manifest icon missing from dist: ${icon.src}`)

const sw = readFileSync(join(DIST, 'sw.js'), 'utf8')
check(sw.includes(`"${BASE}index.html"`), `sw.js navigateFallback is not ${BASE}index.html`)
check(!/["'`]\/(?!daily-journal\/)[A-Za-z0-9_.-]+\.(?:js|css|html|png|svg)["'`]/.test(sw), 'sw.js references a root-relative file outside the base path')

const html = readFileSync(join(DIST, 'index.html'), 'utf8')
for (const m of html.matchAll(/\b(?:href|src)="(\/[^"]*)"/g)) {
  check(m[1].startsWith(BASE), `index.html references ${m[1]} outside ${BASE}`)
}

if (failures.length) {
  for (const f of failures) console.error(`FAIL: ${f}`)
  process.exit(1)
}
console.log(`OK: manifest, service worker and index.html all use ${BASE}`)
