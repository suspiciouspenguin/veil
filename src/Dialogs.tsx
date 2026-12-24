import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleCheck,
  Download,
  LoaderCircle,
  LockKeyhole,
  ScanLine,
  ShieldCheck,
  SquareDashed,
  X,
} from 'lucide-react'
import { coverAll, intersection, residuals, type Edits, type Hit } from './geometry'
import { checkMetadata } from './metadata'
import { decode, encode, fileSize, render, type Picture } from './pixels'
import { scan } from './scan'

export function Dialog({
  children,
  title,
  onClose,
  wide = false,
}: {
  children: ReactNode
  title: string
  onClose: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      aria-labelledby="modal-heading"
      ref={ref}
      onCancel={onClose}
      className={wide ? 'wide' : ''}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className="dialog-body">
        <div className="dialog-title">
          <h2 id="modal-heading">{title}</h2>
          <button className="icon" aria-label="Close" onClick={onClose}>
            <X size={21} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Guide({ onClose, shortcuts }: { onClose: () => void; shortcuts: boolean }) {
  return (
    <Dialog title={shortcuts ? 'Keyboard shortcuts' : 'How Veil works'} onClose={onClose}>
      {shortcuts ? (
        <div className="keys">
          {[
            ['Select a mask', 'V'],
            ['Pan a zoomed image', 'H'],
            ['Draw a mask', 'M'],
            ['Show or hide guides', 'G'],
            ['Compare images', 'C'],
            ['Undo', '⌘ / Ctrl + Z'],
            ['Redo', '⌘ / Ctrl + Shift + Z'],
            ['Paste image', '⌘ / Ctrl + V'],
            ['Leave tool or comparison', 'Esc'],
          ].map(([name, key]) => (
            <div key={name}>
              {name}
              <kbd>{key}</kbd>
            </div>
          ))}
        </div>
      ) : (
        <div className="help">
          <div>
            <LockKeyhole />
            <section>
              <b>Start with a local image</b>
              <p>
                Upload, drop or paste a JPG, PNG or WebP. Veil runs on your device. There’s no server
                upload or saved photo history.
              </p>
            </section>
          </div>
          <div>
            <ScanLine />
            <section>
              <b>Review the suggestions</b>
              <p>
                YuNet finds faces, Tesseract reads printed English text and ZXing finds codes. Scores are
                detector estimates. The editor shows original thumbnails while you work.
              </p>
            </section>
          </div>
          <div>
            <SquareDashed />
            <section>
              <b>Decide what stays visible</b>
              <p>
                Click a mask or switch to reveal a region. Draw over missed details like a street sign,
                tattoo or reflection. Use Solid for sensitive areas. Blur and pixelation can leave clues.
              </p>
            </section>
          </div>
          <div>
            <ShieldCheck />
            <section>
              <b>Check the actual file</b>
              <p>
                Export flattens the photo, drops original metadata and scans the encoded result again.
                Review it yourself too. Both scans can miss details, especially small or angled faces and
                text.
              </p>
            </section>
          </div>
          <button className="btn primary" onClick={onClose}>
            Back to editor
          </button>
        </div>
      )}
    </Dialog>
  )
}

type Report = {
  url: string
  bytes: number
  hits: Hit[]
  failed: string[]
  stripped: boolean
  count: number
}
type ExportProps = {
  picture: Picture
  edits: Edits
  failed: string[]
  onEdit: (edits: Edits, group?: string) => void
  onClose: () => void
}

type Trial = { strength: number; count: number }

function canStrengthen(report: Report, edits: Edits) {
  return (
    edits.style !== 'Solid' &&
    edits.strength < 100 &&
    !report.failed.length &&
    report.count > 0 &&
    report.count === report.hits.length &&
    report.hits.every(
      (h) =>
        h.kind === 'Face' &&
        edits.masks.some(
          (m) => m.enabled && intersection(m, h) > 0.3 * (m.w * m.h + h.w * h.h - intersection(m, h))
        )
    )
  )
}

function describe(report: Report) {
  const findings = []
  if (report.failed.length) findings.push('Incomplete scan for ' + report.failed.join(', ') + '.')
  if (report.count) {
    const faces = report.hits.slice(0, report.count).every((h) => h.kind === 'Face')
    const subject = faces ? 'face' : 'region'
    findings.push(
      report.count === 1
        ? 'One ' + subject + ' is still detectable in this file.'
        : report.count + ' ' + subject + 's are still detectable in this file.'
    )
  }
  const known = report.hits.length - report.count
  if (known)
    findings.push(known === 1 ? 'One area was left unmasked.' : known + ' areas were left unmasked.')
  if (!report.stripped) findings.push('Try a different file format.')
  return findings.join(' ') || 'Veil found no faces, readable text or codes in this file.'
}

export function ExportReview({ picture, edits, failed, onEdit, onClose }: ExportProps) {
  const [format, setFormat] = useState<'png' | 'jpeg'>('png')
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [pass, setPass] = useState(1)
  const [trials, setTrials] = useState<Trial[]>([])
  const [auto, setAuto] = useState(false)
  function strengthen(r: Report) {
    setTrials((t) => [...t, { strength: edits.strength, count: r.count }])
    setAuto(true)
    onEdit({ ...edits, strength: Math.min(100, Math.max(50, edits.strength + 15)) }, 'auto')
  }
  const { source } = picture
  const { width, height } = source
  useEffect(() => {
    let stale = false,
      url = ''
    setReport(undefined)
    setError(false)
    setConfirm(false)
    async function verify() {
      const blob = await encode(render(source, edits), format)
      if (stale) return
      const stripped = checkMetadata(await blob.arrayBuffer())
      const decoded = await decode(blob)
      const result = await scan(decoded.source)
      if (stale) return
      const current = {
        url: '',
        stripped,
        bytes: blob.size,
        hits: residuals(result.hits, edits.masks),
        failed: [...new Set([...failed, ...result.failed])],
        count: result.hits.length,
      }
      if (auto && canStrengthen(current, edits)) {
        strengthen(current)
        return
      }
      url = URL.createObjectURL(blob)
      setReport({ ...current, url })
    }
    verify().catch(() => {
      if (!stale) setError(true)
    })
    return () => {
      stale = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [edits, source, format, failed, pass])
  const flagged = report && (report.hits.length || report.failed.length || !report.stripped)
  function download() {
    if (!report || !report.stripped) return
    const a = document.createElement('a')
    a.href = report.url
    a.download = 'veil-redacted.' + (format === 'png' ? 'png' : 'jpg')
    a.click()
  }
  const track =
    report && !report.failed.length
      ? [...trials, { strength: edits.strength, count: report.count }]
      : trials
  return (
    <Dialog title="Export image" onClose={onClose} wide>
      {!picture.sample && (
        <p className="copy-note">
          This export uses Redact settings only. Return to Group photo to apply everyone’s choices.
        </p>
      )}
      <div className="export-layout">
        <div className="output-pane">
          <div className="output-img">
            {!report ? (
              <span>
                {error ? <CircleAlert /> : <LoaderCircle className="spin" />}
                {error
                  ? 'Couldn’t check this file'
                  : auto
                    ? 'Testing ' + edits.strength + '% strength…'
                    : 'Re-scanning export…'}
              </span>
            ) : (
              <div className="proof">
                <img src={report.url} alt="Encoded image for download" />
                {report.hits.map((h, i) => (
                  <i
                    key={i}
                    style={{
                      top: (h.y / height) * 100 + '%',
                      left: (h.x / width) * 100 + '%',
                      width: (h.w / width) * 100 + '%',
                      height: (h.h / height) * 100 + '%',
                    }}
                  />
                ))}
              </div>
            )}
          </div>
          <p>
            {width} × {height} px {report && ' · ' + fileSize(report.bytes)}{' '}
            {picture.scaled && ' · Resized'}
          </p>
        </div>
        <div className="review">
          <div className="format">
            File format{' '}
            <div>
              {(['png', 'jpeg'] as const).map((v) => (
                <button
                  disabled={!report && !error}
                  key={v}
                  aria-pressed={format === v}
                  onClick={() => {
                    if (v !== format) {
                      setAuto(false)
                      setTrials([])
                      setFormat(v)
                    }
                  }}
                >
                  {v.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {trials.length > 0 && (
            <div className="trials">
              <b>Strength test</b>
              <div>
                {track.map((t) => (
                  <span key={t.strength}>
                    <b>{t.strength}%</b>
                    <small>
                      {t.count} {t.count === 1 ? 'hit' : 'hits'}
                    </small>
                  </span>
                ))}
              </div>
            </div>
          )}
          {error ? (
            <>
              <p>Try a different format or a smaller image.</p>
              <button className="btn" onClick={() => setPass(pass + 1)}>
                Retry
              </button>
            </>
          ) : !report ? (
            <p role="status">
              Decoding the final file, checking metadata and running the detectors again on the new
              pixels.
            </p>
          ) : (
            <>
              <section className={'result ' + (flagged ? 'attention' : '')}>
                <b role="status">
                  {flagged ? <CircleAlert /> : <ShieldCheck />}
                  {flagged ? 'Review before sharing' : 'No detections on re-scan'}
                </b>
                <p>{describe(report)}</p>
              </section>
              <div className="check-row">
                {report.stripped ? <CircleCheck /> : <CircleAlert />}
                {report.stripped ? 'Original metadata removed' : 'Metadata check failed'}
              </div>
              <div className="check-row">
                <Check />
                {edits.masks.filter((m) => m.enabled).length} of {edits.masks.length} masks applied
              </div>
              <p>
                AI can miss details.{' '}
                {edits.style !== 'Solid'
                  ? 'Blur and pixelation can leave clues. Solid gives stronger cover.'
                  : 'Check for identifying clues outside the masks.'}
              </p>
              {report.hits.length > 0 && (
                <button
                  className="btn primary"
                  onClick={() => {
                    setAuto(false)
                    setTrials([])
                    onEdit(coverAll(edits, report.hits))
                  }}
                >
                  Cover all with solid &amp; recheck
                </button>
              )}
              {canStrengthen(report, edits) && (
                <button className="btn" onClick={() => strengthen(report)}>
                  Try stronger masks
                </button>
              )}
              {!!flagged && report.stripped && (
                <label className="ack">
                  <input
                    type="checkbox"
                    checked={confirm}
                    onChange={(e) => setConfirm(e.target.checked)}
                  />
                  I reviewed the remaining risks.
                </label>
              )}
              <button
                className={'btn ' + (!flagged ? 'primary' : '')}
                disabled={!report.stripped || (!!flagged && !confirm)}
                onClick={download}
              >
                <Download size={17} />
                Download {format.toUpperCase()}
              </button>
            </>
          )}
          <button className="back" onClick={onClose}>
            <ArrowLeft size={15} />
            Back to editor
          </button>
        </div>
      </div>
    </Dialog>
  )
}
