import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  Earth,
  EyeOff,
  ExternalLink,
  MessagesSquare,
  QrCode,
  Smartphone,
} from 'lucide-react'
import QRCode from 'qrcode'
import { Dialog } from './Dialogs'
import { Thumbnail } from './Inspector'
import { inviteCodes, parseInvite, scopes, type Answer } from './permission'
import type { Mask } from './geometry'

export const indexName = (index: number) => 'Person ' + String(index + 1).padStart(2, '0')
const icons = { none: EyeOff, chat: MessagesSquare, both: Earth }

function Choices({ onAnswer }: { onAnswer: (choice: Answer) => void }) {
  const [answer, setAnswer] = useState<Answer>('pending')
  return (
    <>
      <h3>Where can we show your face?</h3>
      <div className="options">
        {scopes.map((s) => {
          const Icon = icons[s.id]
          return (
            <button key={s.id} aria-pressed={answer === s.id} onClick={() => setAnswer(s.id)}>
              <Icon size={21} />
              <span>
                <b>{s.label}</b>
                <small>{s.detail}</small>
              </span>
              <i>{answer === s.id && <Check size={13} />}</i>
            </button>
          )
        })}
      </div>
      <button
        className="btn primary confirm-answer"
        disabled={answer === 'pending'}
        onClick={() => onAnswer(answer)}
      >
        Confirm choice <ArrowRight size={17} />
      </button>
    </>
  )
}

// Only the face's ordinal and three random response codes cross devices.
// The photographer matches the returned number in the same open prompt.
// The codes route answers. They do not authenticate the respondent.
function ByPhone({ index, onAnswer }: { index: number; onAnswer: (choice: Answer) => void }) {
  const [codes] = useState(inviteCodes)
  const url = new URL(location.href)
  url.search = ''
  url.hash = 'answer=' + [index + 1, ...codes].join('-')
  const [qr, setQr] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState(false)
  const address = url.href
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  useEffect(() => {
    void QRCode.toDataURL(address, { width: 340, margin: 2, color: { dark: '#171725' } })
      .then(setQr)
      .catch(() => setQr(''))
  }, [address])
  return (
    <div className="by-phone">
      <p>
        Show this person the photo here, then let them scan to choose on their own phone. The QR contains
        no photo or name.
      </p>
      {qr && <img src={qr} alt="Scan to answer this photo request" />}
      {local && (
        <small>Local preview works on this computer. Use the hosted site for other phones.</small>
      )}
      <a href={address} target="_blank" rel="noopener noreferrer">
        Open response page <ExternalLink size={14} />
      </a>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const i = codes.indexOf(code)
          if (i < 0) {
            setError(true)
            return
          }
          onAnswer(scopes[i].id)
        }}
      >
        <label htmlFor="number-code">Enter their six-digit reply</label>
        <div>
          <input
            id="number-code"
            inputMode="numeric"
            autoComplete="off"
            value={code}
            placeholder="000000"
            maxLength={6}
            onChange={(e) => {
              setCode(e.target.value.replace(/\D/g, ''))
              setError(false)
            }}
          />
          <button className="btn primary" disabled={code.length !== 6}>
            Apply
          </button>
        </div>
        {error && <small role="alert">This code doesn’t match the open request.</small>}
      </form>
      <small>
        Only use this in person. Anyone with this QR can respond. Closing this request expires the codes.
      </small>
    </div>
  )
}

export function Reply() {
  const invite = parseInvite(location.hash)
  const [choice, setChoice] = useState<Answer>('pending')
  const pick = scopes.findIndex((s) => s.id === choice)
  return (
    <main className="reply-page">
      <div className="brand">
        <img src="./veil.svg" alt="" />
        Veil
      </div>
      <section className="ask">
        {!invite ? (
          <h2>This request is invalid.</h2>
        ) : (
          <>
            <div className="ask-who">
              <Smartphone />
              <span>
                <b>{indexName(invite.number - 1)}</b>
                <small>One photo · In-person request</small>
              </span>
            </div>
            {pick < 0 ? (
              <>
                <p>
                  Check the photo on the photographer’s screen. Confirm that the highlighted person is
                  you. Anyone receiving a copy could reshare it.
                </p>
                <Choices onAnswer={setChoice} />
              </>
            ) : (
              <div className="response">
                <h3>{scopes[pick].label}</h3>
                <p>Show this code to the photographer.</p>
                <output>{invite.codes[pick]}</output>
                <small>
                  Nothing is sent automatically. The photographer needs to enter your code in the open
                  request.
                </small>
                <button className="btn" onClick={() => setChoice('pending')}>
                  Change my choice
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  )
}

type Props = {
  index: number
  person: Mask
  source: HTMLCanvasElement
  saved: Answer
  onAnswer: (answer: Answer) => void
  onClose: () => void
}

export function Ask({ index, person, source, onAnswer, onClose, saved }: Props) {
  const [phone, setPhone] = useState(false)
  return (
    <Dialog title={phone ? 'Ask by QR code' : 'Your photo choice'} onClose={onClose}>
      <div className="ask">
        <div className="ask-who">
          <Thumbnail source={source} region={person} />
          <span>
            <b>{indexName(index)}</b>
            <small>One photo · Choose for yourself</small>
          </span>
        </div>
        {phone ? (
          <ByPhone index={index} onAnswer={onAnswer} />
        ) : (
          <>
            <p>Pass this device to the person shown. Anyone who gets a copy could share it again.</p>
            <Choices onAnswer={onAnswer} />
          </>
        )}
        <button className="alternative" onClick={() => setPhone(!phone)}>
          {phone ? <Smartphone size={16} /> : <QrCode size={16} />}
          {phone ? 'Answer on this device' : 'Answer on another phone'}
          <ChevronRight size={15} />
        </button>
        {saved !== 'pending' && (
          <button className="clear-answer" onClick={() => onAnswer('pending')}>
            Clear previous choice
          </button>
        )}
      </div>
    </Dialog>
  )
}
