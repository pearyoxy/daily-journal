import { t1Th } from './keys/t1.th'
import { t3Th } from './keys/t3.th'
import { t4Th } from './keys/t4.th'
import { t5Th } from './keys/t5.th'
import { t6Th } from './keys/t6.th'
import { t7Th } from './keys/t7.th'
import { t8Th } from './keys/t8.th'

/** Thai dictionary: the spread of every task's key file. */
export const th = { ...t1Th, ...t3Th, ...t4Th, ...t5Th, ...t6Th, ...t7Th, ...t8Th }

export type TKey = keyof typeof th
