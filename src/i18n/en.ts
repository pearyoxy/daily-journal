import { t1En } from './keys/t1.en'
import { t3En } from './keys/t3.en'
import { t4En } from './keys/t4.en'
import { t5En } from './keys/t5.en'
import { t6En } from './keys/t6.en'
import { t7En } from './keys/t7.en'
import { t8En } from './keys/t8.en'
import type { TKey } from './th'

/**
 * English dictionary. Typed against the Thai key set, so a key added on one
 * side only fails the type check (and the key-set test).
 */
export const en: Record<TKey, string> = { ...t1En, ...t3En, ...t4En, ...t5En, ...t6En, ...t7En, ...t8En }
