import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deliverFile, downloadFile, readFileText, type ShareEnv, type ShareOutcome } from './fileDelivery'

function readBytes(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(new Uint8Array(r.result as ArrayBuffer))
    r.onerror = () => reject(r.error)
    r.readAsArrayBuffer(blob)
  })
}

const domError = (name: string) => Object.assign(new Error(name), { name })
const NAME = 'daily-journal-backup-2026-12-09.json'

function env(over: Partial<ShareEnv> = {}): ShareEnv & { download: ReturnType<typeof vi.fn> } {
  return { download: vi.fn(), ...over } as ShareEnv & { download: ReturnType<typeof vi.fn> }
}

async function outcome(d: ReturnType<typeof deliverFile>): Promise<ShareOutcome> {
  if (d.via !== 'share') throw new Error(`expected share, got ${d.via}`)
  return d.done
}

describe('deliverFile: Web Share path', () => {
  it('shares an application/json File synchronously, with no title or text', async () => {
    const share = vi.fn(() => Promise.resolve())
    const canShare = vi.fn(() => true)
    const e = env({ share, canShare })
    const d = deliverFile(NAME, '{"a":"ไทย"}', 'application/json', e)
    // synchronous: share() has already been called when deliverFile returns (iOS user activation)
    expect(share).toHaveBeenCalledTimes(1)
    const data = (share.mock.calls[0] as unknown as [ShareData])[0]
    expect(Object.keys(data)).toEqual(['files'])
    const file = data.files![0]
    expect(file.name).toBe(NAME)
    expect(file.type).toBe('application/json')
    expect(new TextDecoder().decode(await readBytes(file))).toBe('{"a":"ไทย"}')
    expect(await outcome(d)).toBe('shared')
    expect(e.download).not.toHaveBeenCalled()
  })

  it('AbortError (share sheet closed) is "cancelled"', async () => {
    const d = deliverFile(NAME, '{}', 'application/json', env({ canShare: () => true, share: () => Promise.reject(domError('AbortError')) }))
    expect(await outcome(d)).toBe('cancelled')
  })

  it('InvalidStateError (a share is already open) is "busy"', async () => {
    const d = deliverFile(NAME, '{}', 'application/json', env({ canShare: () => true, share: () => Promise.reject(domError('InvalidStateError')) }))
    expect(await outcome(d)).toBe('busy')
  })

  it('any other rejection is "failed"', async () => {
    for (const err of [domError('NotAllowedError'), domError('DataError'), new TypeError('x'), 'weird']) {
      const d = deliverFile(NAME, '{}', 'application/json', env({ canShare: () => true, share: () => Promise.reject(err) }))
      expect(await outcome(d)).toBe('failed')
    }
  })

  it('a share() that throws synchronously is "failed", not an exception', async () => {
    const d = deliverFile(
      NAME,
      '{}',
      'application/json',
      env({
        canShare: () => true,
        share: () => {
          throw new TypeError('boom')
        },
      }),
    )
    expect(await outcome(d)).toBe('failed')
  })

  it('when application/json is refused, retries as text/plain keeping the .json name and identical bytes', async () => {
    const share = vi.fn(() => Promise.resolve())
    const canShare = vi.fn((d: ShareData) => d.files![0].type === 'text/plain')
    const d = deliverFile(NAME, '{"ไทย":"ข้อมูล"}', 'application/json', env({ share, canShare }))
    expect(canShare).toHaveBeenCalledTimes(2)
    expect(share).toHaveBeenCalledTimes(1)
    const file = (share.mock.calls[0] as unknown as [ShareData])[0].files![0]
    expect(file.type).toBe('text/plain')
    expect(file.name).toBe(NAME)
    expect(new TextDecoder().decode(await readBytes(file))).toBe('{"ไทย":"ข้อมูล"}')
    expect(await outcome(d)).toBe('shared')
  })
})

describe('deliverFile: <a download> fallback', () => {
  it('downloads when canShare refuses both types', () => {
    const share = vi.fn(() => Promise.resolve())
    const e = env({ share, canShare: () => false })
    const d = deliverFile(NAME, '{}', 'application/json', e)
    expect(d.via).toBe('download')
    expect(share).not.toHaveBeenCalled()
    expect(e.download).toHaveBeenCalledTimes(1)
    const file = e.download.mock.calls[0][0] as File
    expect(file.name).toBe(NAME)
    expect(file.type).toBe('application/json')
  })

  it('downloads when there is no navigator.share', () => {
    const e = env({ canShare: () => true })
    expect(deliverFile(NAME, '{}', 'application/json', e).via).toBe('download')
    expect(e.download).toHaveBeenCalledTimes(1)
  })

  it('downloads when share exists but canShare does not (file sharing support unknown)', () => {
    const share = vi.fn(() => Promise.resolve())
    const e = env({ share })
    expect(deliverFile(NAME, '{}', 'application/json', e).via).toBe('download')
    expect(share).not.toHaveBeenCalled()
  })

  it('treats a throwing canShare as "no"', () => {
    const e = env({
      share: vi.fn(() => Promise.resolve()),
      canShare: () => {
        throw new TypeError('bad')
      },
    })
    expect(deliverFile(NAME, '{}', 'application/json', e).via).toBe('download')
  })

  it('reports "unavailable" if even the download cannot start', () => {
    const e = env()
    e.download.mockImplementation(() => {
      throw new Error('no blob URLs')
    })
    expect(deliverFile(NAME, '{}', 'application/json', e).via).toBe('unavailable')
  })
})

describe('downloadFile', () => {
  const revoked: string[] = []
  let clicks: { download: string; href: string; inDom: boolean }[] = []

  beforeEach(() => {
    vi.useFakeTimers()
    revoked.length = 0
    clicks = []
    URL.createObjectURL = vi.fn(() => 'blob:test/1')
    URL.revokeObjectURL = vi.fn((u: string) => void revoked.push(u))
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push({ download: this.download, href: this.getAttribute('href') ?? '', inDom: document.body.contains(this) })
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('clicks a temporary <a download> with a blob URL, removes it, and revokes the URL later', () => {
    downloadFile(new File(['x'], NAME, { type: 'application/json' }))
    expect(clicks).toEqual([{ download: NAME, href: 'blob:test/1', inDom: true }])
    expect(document.querySelectorAll('a').length).toBe(0)
    expect(revoked).toEqual([])
    vi.advanceTimersByTime(60_000)
    expect(revoked).toEqual(['blob:test/1'])
  })
})

describe('readFileText', () => {
  it('reads UTF-8 text including Thai', async () => {
    expect(await readFileText(new File(['{"text":"เจอเพื่อนเก่า"}'], 'b.json'))).toBe('{"text":"เจอเพื่อนเก่า"}')
  })
})
