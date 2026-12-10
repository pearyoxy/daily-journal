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

  it('when application/json is refused, shares text/plain synchronously, keeping the .json name and identical bytes', async () => {
    const share = vi.fn(() => Promise.resolve())
    const canShare = vi.fn((d: ShareData) => d.files![0].type === 'text/plain')
    const d = deliverFile(NAME, '{"ไทย":"ข้อมูล"}', 'application/json', env({ share, canShare }))
    expect(share).toHaveBeenCalledTimes(1) // synchronous
    const data = (share.mock.calls[0] as unknown as [ShareData])[0]
    expect(Object.keys(data)).toEqual(['files'])
    const file = data.files![0]
    expect(file.type).toBe('text/plain')
    expect(file.name).toBe(NAME)
    expect(new TextDecoder().decode(await readBytes(file))).toBe('{"ไทย":"ข้อมูล"}')
    expect(await outcome(d)).toBe('shared')
  })

  it('a synchronous share() throw falls back like a rejection (text/plain, then download)', async () => {
    const share = vi.fn(() => {
      throw new TypeError('boom')
    })
    const e = env({ canShare: () => true, share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('downloaded')
    expect(share).toHaveBeenCalledTimes(2)
    expect(e.download).toHaveBeenCalledTimes(1)
  })
})

describe('deliverFile: fallback chain after a failed share', () => {
  const sharedTypes = (share: ReturnType<typeof vi.fn>) =>
    share.mock.calls.map((c) => (c as unknown as [ShareData])[0].files![0].type)

  it('a non-abort error on the application/json share falls back to a text/plain File share (same name and bytes, files only)', async () => {
    for (const err of [domError('NotAllowedError'), domError('DataError'), new TypeError('x'), 'weird']) {
      const share = vi
        .fn<(d: ShareData) => Promise<void>>()
        .mockRejectedValueOnce(err)
        .mockResolvedValueOnce(undefined)
      const e = env({ canShare: () => true, share })
      const d = deliverFile(NAME, '{"ไทย":1}', 'application/json', e)
      expect(share).toHaveBeenCalledTimes(1) // the first share is still synchronous
      expect(await outcome(d)).toBe('shared')
      expect(sharedTypes(share)).toEqual(['application/json', 'text/plain'])
      const data = share.mock.calls[1][0]
      expect(Object.keys(data)).toEqual(['files'])
      expect(data.files![0].name).toBe(NAME)
      expect(new TextDecoder().decode(await readBytes(data.files![0]))).toBe('{"ไทย":1}')
      expect(e.download).not.toHaveBeenCalled()
    }
  })

  it('both shares failing falls back to <a download> and reports "downloaded" (caller asks "saved?")', async () => {
    const share = vi.fn(() => Promise.reject(domError('NotAllowedError')))
    const e = env({ canShare: () => true, share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('downloaded')
    expect(share).toHaveBeenCalledTimes(2)
    expect(e.download).toHaveBeenCalledTimes(1)
    const file = e.download.mock.calls[0][0] as File
    expect(file.name).toBe(NAME)
    expect(file.type).toBe('application/json')
  })

  it('json share fails and canShare refuses text/plain: straight to <a download>', async () => {
    const share = vi.fn(() => Promise.reject(domError('NotAllowedError')))
    const e = env({ canShare: (d) => d.files![0].type === 'application/json', share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('downloaded')
    expect(share).toHaveBeenCalledTimes(1)
    expect(e.download).toHaveBeenCalledTimes(1)
  })

  it('a text/plain-only share (json refused) that fails falls back to <a download>', async () => {
    const share = vi.fn(() => Promise.reject(domError('NotAllowedError')))
    const e = env({ canShare: (d) => d.files![0].type === 'text/plain', share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('downloaded')
    expect(sharedTypes(share)).toEqual(['text/plain'])
    expect(e.download).toHaveBeenCalledTimes(1)
  })

  it('"failed" only when every route including the download is unavailable', async () => {
    const e = env({ canShare: () => true, share: () => Promise.reject(domError('NotAllowedError')) })
    e.download.mockImplementation(() => {
      throw new Error('no blob URLs')
    })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('failed')
  })

  it('AbortError on the json share is a user cancel: no fallback share, no download', async () => {
    const share = vi.fn(() => Promise.reject(domError('AbortError')))
    const e = env({ canShare: () => true, share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('cancelled')
    expect(share).toHaveBeenCalledTimes(1)
    expect(e.download).not.toHaveBeenCalled()
  })

  it('AbortError on the text/plain fallback share is also a cancel: no download', async () => {
    const share = vi
      .fn<(d: ShareData) => Promise<void>>()
      .mockRejectedValueOnce(domError('NotAllowedError'))
      .mockRejectedValueOnce(domError('AbortError'))
    const e = env({ canShare: () => true, share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('cancelled')
    expect(e.download).not.toHaveBeenCalled()
  })

  it('InvalidStateError (a share is already open) is "busy": no fallback, no download', async () => {
    const share = vi.fn(() => Promise.reject(domError('InvalidStateError')))
    const e = env({ canShare: () => true, share })
    expect(await outcome(deliverFile(NAME, '{}', 'application/json', e))).toBe('busy')
    expect(share).toHaveBeenCalledTimes(1)
    expect(e.download).not.toHaveBeenCalled()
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
