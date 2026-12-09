// Device probe (Task 1, removed in Task 7a). Exempt from i18n on purpose: it is a throwaway
// diagnostic for the owner's iPad, so its Thai strings are hard-coded here.
import { useEffect, useRef, useState } from 'react'
import { useMeta } from '../../db/meta'
import { isStandalone } from '../standalone'

const PROBE_FILE = 'daily-journal-probe.json'

function makeProbeFile(): File {
  return new File([JSON.stringify({ app: 'daily-journal', probe: true, at: new Date().toISOString() })], PROBE_FILE, {
    type: 'application/json',
  })
}

function ShareProbe() {
  const [canShare, setCanShare] = useState<string>('—')
  const [result, setResult] = useState<string>('')

  const share = async () => {
    const file = makeProbeFile()
    const data = { files: [file] }
    const can = typeof navigator.canShare === 'function' ? navigator.canShare(data) : undefined
    setCanShare(can === undefined ? 'ไม่รองรับ (ไม่มี navigator.canShare)' : String(can))
    if (typeof navigator.share !== 'function') {
      setResult('ไม่รองรับ (ไม่มี navigator.share)')
      return
    }
    try {
      await navigator.share(data)
      setResult('แชร์สำเร็จ')
    } catch (e) {
      setResult(`ผิดพลาด: ${e instanceof Error ? e.name : String(e)}`)
    }
  }

  return (
    <div className="probe-row">
      <button type="button" className="btn" onClick={() => void share()}>
        แชร์ไฟล์ตัวอย่าง {PROBE_FILE}
      </button>
      <p className="muted" data-testid="probe-canshare">
        canShare: {canShare}
      </p>
      <p className="muted" data-testid="probe-share-result">
        {result}
      </p>
    </div>
  )
}

function FilePickProbe() {
  const [picked, setPicked] = useState<{ name: string; size: number } | null>(null)
  return (
    <div className="probe-row">
      <label>
        เลือกไฟล์
        <input
          type="file"
          data-testid="probe-file"
          onChange={(e) => {
            const f = e.target.files?.[0]
            setPicked(f ? { name: f.name, size: f.size } : null)
          }}
        />
      </label>
      <p className="muted" data-testid="probe-file-result">
        {picked ? `${picked.name} — ${picked.size} ไบต์` : ''}
      </p>
    </div>
  )
}

export function ProbeSection() {
  const meta = useMeta()
  const autoFocus = useRef<HTMLTextAreaElement>(null)
  const [focusState, setFocusState] = useState('—')

  useEffect(() => {
    autoFocus.current?.focus()
    setFocusState(document.activeElement === autoFocus.current ? 'focus() สำเร็จ' : 'focus() ไม่ติด')
  }, [])

  return (
    <section className="card" data-testid="probe-section">
      <h2>ทดสอบเครื่อง</h2>

      <h3>(a) Scribble</h3>
      <label>
        ลองเขียนภาษาไทยด้วย Apple Pencil
        <textarea className="probe-textarea" rows={2} data-testid="probe-scribble" />
      </label>
      <label>
        ช่องที่โฟกัสอัตโนมัติเมื่อเปิดหน้านี้
        <textarea ref={autoFocus} className="probe-textarea" rows={1} data-testid="probe-autofocus" />
      </label>
      <p className="muted" data-testid="probe-focus-result">
        {focusState}
      </p>

      <h3>(b) แชร์ไฟล์</h3>
      <ShareProbe />

      <h3>(c) เลือกไฟล์</h3>
      <FilePickProbe />

      <h3>(d) persist() และโหมดแอป</h3>
      <p className="muted" data-testid="probe-persist">
        persist(): {meta === undefined ? '…' : `ขอแล้ว=${meta.persistRequested}, persisted=${meta.persisted}`}
      </p>
      <p className="muted" data-testid="probe-standalone">
        standalone: {String(isStandalone())}
      </p>
    </section>
  )
}
