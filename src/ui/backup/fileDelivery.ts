/**
 * Hands the generated Backup file to the owner. This is the ONLY place that
 * knows how a file leaves the app.
 *
 * Mechanism, as confirmed by the Task 2 iPad probe:
 * 1. PRIMARY: navigator.share({ files: [one application/json File] }) with no
 *    title/text (owner: Save to Files -> Google Drive; the promise resolves
 *    after saving, rejects with AbortError when the sheet is dismissed);
 * 2. AbortError is a user cancel: no fallback, nothing recorded, no message;
 * 3. any other share failure, or canShare false/missing for application/json,
 *    falls back to the same bytes and name as a `text/plain` File share;
 * 4. if that is unavailable or fails too, an `<a download>` Blob link; the
 *    caller then asks the owner whether the file was saved.
 *
 * iOS only allows share() during the tap's user activation, so deliverFile is
 * deliberately NOT async: the first share() call runs synchronously in the
 * caller's tap handler. Callers must not await anything before calling it.
 * Fallbacks after a rejected share run later, outside the tap; if iOS refuses
 * them they fail and the chain continues to the download.
 */

export interface ShareEnv {
  share?: (data: ShareData) => Promise<void>
  canShare?: (data: ShareData) => boolean
  download: (file: File) => void
}

/**
 * shared: a share promise resolved; cancelled: AbortError (sheet closed, no
 * fallback); busy: InvalidStateError (another share is still open, ignore the
 * tap); downloaded: every share failed and `<a download>` was started, so the
 * caller must ask "saved?"; failed: not even the download could start.
 */
export type ShareOutcome = 'shared' | 'cancelled' | 'busy' | 'downloaded' | 'failed'

type ShareResult = 'shared' | 'cancelled' | 'busy' | 'failed'

export type Delivery = { via: 'share'; done: Promise<ShareOutcome> } | { via: 'download' } | { via: 'unavailable' }

const DOWNLOAD_URL_LIFETIME_MS = 60_000

export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS)
}

export function browserShareEnv(): ShareEnv {
  const nav = navigator as Navigator & Partial<Pick<Navigator, 'share' | 'canShare'>>
  return {
    share: typeof nav.share === 'function' ? (data) => nav.share!(data) : undefined,
    canShare: typeof nav.canShare === 'function' ? (data) => nav.canShare!(data) : undefined,
    download: downloadFile,
  }
}

function errorName(e: unknown): string | undefined {
  return typeof e === 'object' && e !== null && typeof (e as { name?: unknown }).name === 'string'
    ? (e as { name: string }).name
    : undefined
}

function toResult(e: unknown): ShareResult {
  const name = errorName(e)
  if (name === 'AbortError') return 'cancelled'
  if (name === 'InvalidStateError') return 'busy'
  return 'failed'
}

function accepts(canShare: NonNullable<ShareEnv['canShare']>, file: File): boolean {
  try {
    return canShare({ files: [file] }) === true
  } catch {
    return false
  }
}

/** One share attempt with a single File. Never throws; a synchronous throw counts as a failure. */
function shareOne(env: ShareEnv, file: File): Promise<ShareResult> {
  try {
    return env.share!({ files: [file] }).then(
      (): ShareResult => 'shared',
      (e: unknown) => toResult(e),
    )
  } catch (e) {
    return Promise.resolve(toResult(e))
  }
}

function downloadOutcome(env: ShareEnv, file: File): ShareOutcome {
  try {
    env.download(file)
    return 'downloaded'
  } catch {
    return 'failed'
  }
}

export function deliverFile(name: string, content: string, mime: string, env: ShareEnv = browserShareEnv()): Delivery {
  const file = new File([content], name, { type: mime })

  if (env.share && env.canShare) {
    const plain = mime === 'text/plain' ? undefined : new File([content], name, { type: 'text/plain' })
    const plainOk = plain !== undefined && accepts(env.canShare, plain)
    // After a share failed (not cancelled): text/plain if allowed and not yet tried, then the download.
    const afterFailure = (): Promise<ShareOutcome> =>
      plainOk
        ? shareOne(env, plain).then((r) => (r === 'failed' ? downloadOutcome(env, file) : r))
        : Promise.resolve(downloadOutcome(env, file))

    if (accepts(env.canShare, file)) {
      return { via: 'share', done: shareOne(env, file).then((r) => (r === 'failed' ? afterFailure() : r)) }
    }
    if (plainOk) {
      return { via: 'share', done: shareOne(env, plain).then((r) => (r === 'failed' ? downloadOutcome(env, file) : r)) }
    }
  }

  try {
    env.download(file)
    return { via: 'download' }
  } catch {
    return { via: 'unavailable' }
  }
}

/** Reads a picked file as UTF-8 text (FileReader works on every iPadOS version we target). */
export function readFileText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('read failed'))
    reader.readAsText(file, 'utf-8')
  })
}
