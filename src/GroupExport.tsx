import { useEffect, useState } from 'react'
import { CircleAlert, CircleCheck, Download, Earth, LoaderCircle, MessagesSquare } from 'lucide-react'
import type { Mask } from './geometry'
import { audienceNames, type Answers, type Audience, type Cover } from './permission'
import { checkCopy, type CopyCheck } from './groupPixels'
import { Dialog } from './Dialogs'

const audiences: Audience[] = ['chat', 'public']
type Props = {
  source: HTMLCanvasElement
  masks: Mask[]
  answers: Answers
  style: Cover
  failed: string[]
  onClose: () => void
  onRepair: (regions: Mask[]) => void
}
function Result({ report, source }: { report: CopyCheck; source: HTMLCanvasElement }) {
  const { audience, url, visible, covered, opaque, clean, unexpected, missing, failed } = report
  const [seen, setSeen] = useState(false)
  const blocked = !opaque || !clean || !!failed.length || unexpected.length > 0
  const label = audienceNames[audience]
  return (
    <section className="copy-check">
      <h3>
        {audience === 'chat' ? <MessagesSquare size={18} /> : <Earth size={18} />}
        {label}
        <small>{visible} allowed</small>
      </h3>
      <div className="copy-photo">
        <div className="proof">
          <img src={url} alt={label + ' export'} />
          {unexpected.map((r, i) => (
            <i
              key={i}
              style={{
                left: (r.x / source.width) * 100 + '%',
                top: (r.y / source.height) * 100 + '%',
                width: (r.w / source.width) * 100 + '%',
                height: (r.h / source.height) * 100 + '%',
              }}
            />
          ))}
        </div>
      </div>
      <div className={'verdict ' + (blocked || missing ? 'caution' : '')} role="status">
        {blocked || missing ? <CircleAlert size={18} /> : <CircleCheck size={18} />}
        {failed.length
          ? 'Scan unavailable for ' + failed.join(', ')
          : !opaque
            ? 'Cover check failed'
            : !clean
              ? 'Metadata check failed'
              : unexpected.length
                ? unexpected.length + ' unexpected regions'
                : missing
                  ? 'Fewer faces detected than expected'
                  : 'No unexpected detections'}
      </div>
      {opaque && (
        <p>
          {covered
            ? 'Opaque covers verified on ' + covered + (covered === 1 ? ' region.' : ' regions.')
            : 'No covers required by these choices.'}{' '}
          {clean && 'Original metadata removed.'}
        </p>
      )}
      {!blocked && (
        <label className="ack">
          <input type="checkbox" checked={seen} onChange={(e) => setSeen(e.target.checked)} />I checked
          the {label.toLowerCase()} copy.
        </label>
      )}
      <button
        className="btn primary"
        disabled={!seen || blocked}
        onClick={() => {
          const link = document.createElement('a')
          link.href = url
          link.download = audience === 'chat' ? 'veil-group-chat-only.png' : 'veil-public-post.png'
          link.click()
        }}
      >
        <Download size={16} />
        Download {label.toLowerCase()}
      </button>
    </section>
  )
}
export function GroupExport({ source, masks, answers, style, failed, onClose, onRepair }: Props) {
  const [reports, setReports] = useState<CopyCheck[]>([])
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let stale = false
    const urls: string[] = []
    setError(false)
    setReports([])
    async function build() {
      for (const audience of audiences) {
        const result = await checkCopy(source, masks, answers, audience, style, failed)
        if (stale) {
          URL.revokeObjectURL(result.url)
          return
        }
        urls.push(result.url)
        setReports((prev) => [...prev, result])
      }
    }
    build().catch(() => {
      if (!stale) setError(true)
    })
    return () => {
      stale = true
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [source, masks, answers, style, failed, attempt])
  const issues = reports.flatMap((r) => r.unexpected)
  return (
    <Dialog wide title="Check both copies" onClose={onClose}>
      <p className="copy-note">
        Veil reopens each PNG, checks every covered area and scans for unexpected details. Check both
        previews yourself. AI can miss people and identifying clues.
      </p>
      <div className="copies">
        {audiences.map((audience, i) =>
          reports[i] ? (
            <Result key={reports[i].url} report={reports[i]} source={source} />
          ) : (
            <div key={audience} className="copy-loading">
              {error ? <CircleAlert /> : <LoaderCircle className="spin" />}
              {error
                ? 'Unable to check this copy'
                : 'Checking ' + audienceNames[audience].toLowerCase() + '…'}
            </div>
          )
        )}
      </div>
      {error && (
        <button className="btn" onClick={() => setAttempt(attempt + 1)}>
          Retry
        </button>
      )}
      {issues.length > 0 && reports.length === 2 && (
        <button
          className="btn fix-copy"
          onClick={() =>
            onRepair(
              issues.map((h, i) => ({
                ...h,
                kind: 'Manual',
                enabled: true,
                id: 'fix-' + masks.length + '-' + i,
              }))
            )
          }
        >
          Cover flagged areas in both copies &amp; retry
        </button>
      )}
    </Dialog>
  )
}
