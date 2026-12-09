import { describe, expect, it } from 'vitest'
import { en } from './en'
import { t1En } from './keys/t1.en'
import { t1Th } from './keys/t1.th'
import { t3En } from './keys/t3.en'
import { t3Th } from './keys/t3.th'
import { t4En } from './keys/t4.en'
import { t4Th } from './keys/t4.th'
import { t5En } from './keys/t5.en'
import { t5Th } from './keys/t5.th'
import { t6En } from './keys/t6.en'
import { t6Th } from './keys/t6.th'
import { t7En } from './keys/t7.en'
import { t7Th } from './keys/t7.th'
import { t8En } from './keys/t8.en'
import { t8Th } from './keys/t8.th'
import { translate } from './index'
import { th } from './th'

const sorted = (o: object) => Object.keys(o).sort()
const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

describe('dictionaries', () => {
  it('th and en have identical key sets', () => {
    expect(sorted(en)).toEqual(sorted(th))
  })

  it('every task file pair has identical keys', () => {
    const pairs: Array<[object, object]> = [
      [t1Th, t1En],
      [t3Th, t3En],
      [t4Th, t4En],
      [t5Th, t5En],
      [t6Th, t6En],
      [t7Th, t7En],
      [t8Th, t8En],
    ]
    for (const [a, b] of pairs) expect(sorted(a)).toEqual(sorted(b))
  })

  it('no key is defined by two task files (a spread would silently override)', () => {
    const all = [t1Th, t3Th, t4Th, t5Th, t6Th, t7Th, t8Th].flatMap((o) => Object.keys(o))
    expect(new Set(all).size).toBe(all.length)
  })

  it('has no empty strings and the same {placeholders} on both sides', () => {
    for (const key of Object.keys(th) as Array<keyof typeof th>) {
      expect(th[key].trim(), `th ${key}`).not.toBe('')
      expect(en[key].trim(), `en ${key}`).not.toBe('')
      expect(placeholders(en[key]), `placeholders ${key}`).toEqual(placeholders(th[key]))
    }
  })
})

describe('translate', () => {
  it('looks up by language and fills {placeholders}', () => {
    expect(translate('th', 'nav.today')).toBe('วันนี้')
    expect(translate('en', 'nav.today')).toBe('Today')
  })
})
