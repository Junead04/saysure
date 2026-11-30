import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import './LiveCallDemo.css'

const SCRIPT: { role: 'agent' | 'caller'; text: string }[] = [
  { role: 'caller', text: 'I need to move my Thursday appointment. And can you waive the late fee?' },
  { role: 'agent', text: 'I can see Thursday at 11 am. Friday has 3 pm free. Shall I move it there?' },
  { role: 'caller', text: 'Yes, 3 pm.' },
  { role: 'agent', text: "Done. I can't change fees, so I'm passing you to our team with a summary." },
]

const WAVE_HEIGHTS = [12, 22, 9, 28, 16, 34, 13, 25, 19, 30, 10, 21, 15, 32, 11, 24, 18, 27, 12, 20]

const STEP_MS = 1700
const HOLD_MS = 3800

/**
 * Animated preview of a live Voxlet call: waveform, turn-by-turn transcript,
 * and the resulting outcome. Falls back to a static transcript when the user
 * prefers reduced motion.
 */
const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function LiveCallDemo() {
  // steps 1..SCRIPT.length reveal messages; SCRIPT.length + 1 shows the outcome
  const [animated] = useState(() => !prefersReducedMotion())
  const [step, setStep] = useState(() => (animated ? 1 : SCRIPT.length + 1))
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    if (!animated) return
    const advance = (current: number) => {
      const next = current > SCRIPT.length ? 1 : current + 1
      timer.current = setTimeout(
        () => {
          setStep(next)
          advance(next)
        },
        current === SCRIPT.length + 1 ? HOLD_MS : STEP_MS
      )
    }
    advance(1)
    return () => clearTimeout(timer.current)
  }, [animated])

  const callDone = step > SCRIPT.length

  return (
    <div className="vx-call-card" role="img" aria-label="Preview of Saysure answering an inbound call and handing over to a human agent">
      <div className="vx-call-head">
        <div className="vx-call-avatar">SP</div>
        <div>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--color-text-primary)' }}>Sam Porter</div>
          <div style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>Incoming call</div>
        </div>
        <span className="vx-call-live">
          <span className="vx-call-live-dot" />
          {callDone ? 'Resolved' : 'AI answering'}
        </span>
      </div>

      <div className={`vx-wave${animated && !callDone ? ' animate' : ''}`} aria-hidden="true">
        {WAVE_HEIGHTS.map((h, i) => (
          <span key={i} style={{ '--h': h, '--i': i } as React.CSSProperties} />
        ))}
      </div>

      <div className="vx-transcript">
        {SCRIPT.slice(0, Math.min(step, SCRIPT.length)).map((m, i) => (
          <div key={i} className={`vx-msg ${m.role}`}>
            {m.text}
          </div>
        ))}
        {callDone && (
          <span className="vx-outcome">
            <Check size={13} /> Booking updated · Fee question handed over
          </span>
        )}
      </div>
    </div>
  )
}
