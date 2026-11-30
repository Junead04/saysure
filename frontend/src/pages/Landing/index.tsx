import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  CheckCircle,
  FileText,
  Handshake,
  KeyRound,
  Lock,
  Menu,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react'
import SaysureLogo from '../../components/VoxletLogo'
import LiveCallDemo from '../../components/LiveCallDemo'
import shotAgent from '../../assets/landing/step-agent.png'
import shotNumber from '../../assets/landing/step-number.png'
import shotCalls from '../../assets/landing/step-calls.png'
import './landing.css'

function useScrollReveal() {
  useEffect(() => {
    const els = document.querySelectorAll('.lp-reveal')
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('lp-in')
            observer.unobserve(entry.target)
          }
        })
      },
      { threshold: 0.15 }
    )
    els.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
}

const NAV_LINKS = [
  { href: '#how-it-works', label: 'How it works' },
  { href: '#results', label: 'Results' },
  { href: '#security', label: 'Security' },
  { href: '#getting-started', label: 'Get started' },
  { href: '#faq', label: 'FAQ' },
]

const STATS = [
  { value: '60%', label: 'lower cost per interaction' },
  { value: '3×', label: 'call volume, same team' },
  { value: 'Zero', label: 'manual work after the call' },
  { value: '6–8 wks', label: 'from brief to live calls' },
]

const HOW_IT_WORKS = [
  {
    icon: Search,
    num: '1',
    title: 'Looks up',
    text: 'Finds the answer in your databases, CRM and approved content, live on the call.',
  },
  {
    icon: FileText,
    num: '2',
    title: 'Updates',
    text: 'Changes a booking, an order or an account record from what the caller says.',
  },
  {
    icon: Handshake,
    num: '3',
    title: 'Follows through',
    text: 'Emails your team, raises the ticket, sends the confirmation.',
  },
  {
    icon: Phone,
    num: '4',
    title: 'Hands over',
    text: 'Not sure? It says so, and transfers to a person with the summary.',
  },
]

const STEPS = [
  {
    title: 'Create your agent',
    text: 'Write the instructions in plain language, pick a voice, and set the greeting callers hear.',
    shot: shotAgent,
    alt: 'Saysure dashboard: the Create Agent form with identity, voice, prompt, and call timeout settings',
  },
  {
    title: 'Connect your number',
    text: 'Point your existing business number at Saysure, or use your Exotel number from the dashboard.',
    shot: shotNumber,
    alt: 'Saysure dashboard: a phone number marked active and assigned to a voice agent',
  },
  {
    title: 'Take calls',
    text: 'Every conversation lands in your dashboard as a transcript, a recording, and a resolved outcome.',
    shot: shotCalls,
    alt: 'Saysure dashboard: call history with durations, agents, and caller numbers',
  },
]

const RESULTS = [
  {
    tag: 'Call centre · Indian company',
    title: 'Runs its call centre on our voice agent.',
  },
  {
    tag: 'IT helpdesk · US ServiceNow partner',
    title: 'Raises and resolves IT tickets by voice for its ServiceNow team.',
  },
  {
    tag: 'Collections · Indian hospitality company',
    title: 'Calls hotels to collect commission payments when they fall due.',
  },
]

const SECURITY = [
  { icon: ShieldCheck, title: 'Built from scratch', text: 'Our own agents, not a third-party bot. Every answer, action and handover is logged and auditable.' },
  { icon: CheckCircle, title: 'Consent first', text: 'Details are saved only after the caller says yes to the read-back.' },
  { icon: Phone, title: 'Fixed recipients', text: 'Emails go only to an approved list.' },
  { icon: Lock, title: 'No sensitive data', text: 'Never asks for card numbers, passwords or government ID numbers.' },
  { icon: KeyRound, title: 'Encrypted', text: 'In transit and at rest. Keys kept in a secrets manager.' },
  { icon: FileText, title: 'Built for DPDP', text: 'Collects only what is needed and deletes it on schedule.' },
]

const TIMELINE = [
  { weeks: 'Weeks 1–2', title: 'Discover', text: 'Your call types, languages, handover rules and phone setup.' },
  { weeks: 'Weeks 2–3', title: 'Configure', text: 'Your approved content, tone and who gets the emails.' },
  { weeks: 'Weeks 3–6', title: 'Build & test', text: 'Connected to your phone line and tested on real call scenarios.' },
  { weeks: 'Weeks 6–8', title: 'Go live', text: 'Taking real calls, with handover and ongoing support.' },
]

const FAQS = [
  {
    q: 'How fast can we go live?',
    a: 'Most clients are live in 6–8 weeks. We handle the full setup — discovery, configuration, build and testing — before handing over to your team.',
  },
  {
    q: 'Can it speak the caller\'s language and accent?',
    a: 'Yes. Saysure handles multiple Indian and international languages, including regional accents. The language is configured per agent.',
  },
  {
    q: 'What happens when the AI cannot help?',
    a: 'It says so, and transfers to a human agent with a full summary of the call — so the caller never has to repeat themselves.',
  },
  {
    q: 'Does it really work with ServiceNow?',
    a: 'Yes. Mid-call, your agent can look up callers, create and update tickets, check ticket status, and email knowledge articles.',
  },
  {
    q: 'Is call data stored securely?',
    a: 'All data is encrypted in transit and at rest. Keys are kept in a secrets manager. We are built for India\'s DPDP Act — data is collected only as needed and deleted on schedule.',
  },
  {
    q: 'Can it be hosted in our own environment?',
    a: 'Yes. We offer two deployment models: hosted by Sash.Ai on a per-minute subscription, or deployed to your own infrastructure so call data never leaves your systems.',
  },
]

const WAVE = [14, 26, 10, 34, 18, 40, 15, 30, 22, 36, 12, 25, 17, 38, 13, 28, 20, 32, 14, 24, 16, 29]

function GeminiMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81" />
    </svg>
  )
}

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false)
  useScrollReveal()

  return (
    <div className="landing-page">
      {/* Navigation */}
      <header className="lp-nav">
        <div className="lp-nav-inner">
          <Link to="/" aria-label="Saysure home" style={{ textDecoration: 'none', display: 'inline-flex' }}>
            <SaysureLogo size={28} />
          </Link>
          <nav className="lp-nav-links" aria-label="Main">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href}>{l.label}</a>
            ))}
          </nav>
          <div className="lp-nav-actions">
            <Link to="/login" className="lp-signin">Sign in</Link>
            <Link to="/login" className="lp-btn-primary small">Get started</Link>
            <button
              className="lp-menu-btn"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
            >
              {menuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>

      {menuOpen && (
        <nav className="lp-mobile-menu" aria-label="Mobile">
          {NAV_LINKS.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setMenuOpen(false)}>{l.label}</a>
          ))}
          <Link to="/login" style={{ color: 'var(--color-accent)', borderBottom: 'none' }}>
            Get started
          </Link>
        </nav>
      )}

      <main>
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-enter">
              <span className="lp-hero-badge">
                <span className="dot" /> Agentic Voice AI · Inbound and Outbound
              </span>
              <h1>
                The voice agent that only says and does what
                <span className="accent"> you've approved.</span>
              </h1>
              <p className="lp-hero-sub">
                It looks up answers in your systems, updates your records once
                the caller confirms, and hands over to a person when it isn't sure.
              </p>
              <div className="lp-hero-ctas">
                <Link to="/login" className="lp-btn-primary lp-shine">
                  Get started <ArrowRight size={16} />
                </Link>
                <a href="#how-it-works" className="lp-btn-secondary">See how it works</a>
              </div>
              <div style={{ display: 'flex', gap: 20, marginTop: 20, flexWrap: 'wrap' }}>
                {['Inbound and outbound', "The caller's language and accent", 'Live in 6–8 weeks'].map((chip) => (
                  <span key={chip} style={{ fontSize: 12.5, color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: 5 }}>
                    <CheckCircle size={13} style={{ color: 'var(--color-accent)' }} /> {chip}
                  </span>
                ))}
              </div>
            </div>
            <div className="lp-hero-visual">
              <LiveCallDemo />
            </div>
          </div>
        </section>

        {/* Works with */}
        <section className="lp-workswith" aria-label="Integrations">
          <div className="lp-container lp-workswith-row">
            <span className="lp-workswith-label">Works with</span>
            <span className="lp-logo-item">Exotel</span>
            <span className="lp-logo-item"><GeminiMark /> Gemini</span>
            <span className="lp-logo-item">ServiceNow</span>
          </div>
        </section>

        {/* Stats strip */}
        <section className="lp-section" aria-label="Results at a glance">
          <div className="lp-container">
            <div className="lp-tiles lp-reveal" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {STATS.map((s) => (
                <div key={s.value} className="lp-tile" style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '2.2rem', fontWeight: 700, color: 'var(--color-accent)', letterSpacing: '-0.03em', marginBottom: 8 }}>{s.value}</div>
                  <p style={{ margin: 0 }}>{s.label}</p>
                </div>
              ))}
            </div>
            <p className="lp-pricing-note" style={{ marginTop: 20 }}>
              Live today in call centres, IT helpdesks and collections. Figures from Sash.Ai Voice production deployments.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}>
              <span className="lp-hero-badge" style={{ fontSize: 12 }}>
                <ShieldCheck size={13} /> Built for India's DPDP Act · Encrypted in transit and at rest
              </span>
            </div>
          </div>
        </section>

        {/* Why Saysure */}
        <section className="lp-section alt">
          <div className="lp-container">
            <div className="lp-section-head lp-reveal">
              <h2>Sounds human. Says only what's approved.</h2>
            </div>
            <div className="lp-bento lp-reveal">
              <div className="lp-cell">
                <h3>A voice your callers will talk to</h3>
                <p>
                  Picks up instantly, with no press-1 menu. Speaks the caller's language,
                  regional accents too. Natural voice with low delay. Stops when the caller
                  speaks, handles silence.
                </p>
                <div className="lp-cell-visual">
                  <div className="lp-cell-wave" aria-hidden="true">
                    {WAVE.map((h, i) => (
                      <span key={i} style={{ '--h': h, '--i': i } as React.CSSProperties} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="lp-cell tint">
                <h3>And it never guesses</h3>
                <p>
                  A great voice is only safe if it says the right thing.
                </p>
                <div className="lp-cell-visual">
                  <span className="lp-mini-msg caller">"Can you give us 20% off?"</span>
                  <span className="lp-mini-msg agent">"I can't agree pricing on this call. I'll have our team call you back. May I take your details?"</span>
                </div>
              </div>
              <div className="lp-cell">
                <h3>Every call on record</h3>
                <p>Transcript, recording, and resolved outcome for each conversation — visible the moment the call ends.</p>
              </div>
              <div className="lp-cell">
                <h3>Inbound — it answers</h3>
                <p>Answers questions from approved content. Checks an order, booking or account. Changes a record after the caller confirms. Captures new enquiries for your team.</p>
              </div>
              <div className="lp-cell tint">
                <h3>Outbound — it calls</h3>
                <p>Calls back enquiries and requested callbacks. Confirms or moves appointments. Follows up with your approved message. Calls only the lists you approve.</p>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <h2>More than a voice. It works your systems.</h2>
              <p>
                It follows your call script and business rules. Within them, it works out
                what the caller needs and takes the right next step.
              </p>
            </div>
            <div className="lp-tiles lp-reveal" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {HOW_IT_WORKS.map((h) => (
                <div key={h.title} className="lp-tile">
                  <div className="lp-tile-icon"><h.icon size={19} /></div>
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-accent)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>{h.num}</div>
                  <h3>{h.title}</h3>
                  <p>{h.text}</p>
                </div>
              ))}
            </div>
            <p className="lp-pricing-note" style={{ marginTop: 28 }}>
              The rule: it reads only the sources you approve, changes only what you approve, and reads every change back to the caller before it saves.
            </p>
          </div>
        </section>

        {/* Setup steps */}
        <section className="lp-section alt">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <h2>Live before your next missed call.</h2>
              <p>Three steps, no code, straight from the dashboard.</p>
            </div>
            <div className="lp-steps">
              {STEPS.map((s, i) => (
                <div key={s.title} className="lp-reveal">
                  <div className="lp-step-row">
                    <span className="lp-step-num">{i + 1}</span>
                    <div>
                      <h3>{s.title}</h3>
                      <p>{s.text}</p>
                    </div>
                  </div>
                  <div className="lp-shot">
                    <img src={s.shot} alt={s.alt} loading="lazy" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Results */}
        <section id="results" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <h2>Already taking real calls.</h2>
            </div>

            {/* Featured case study */}
            <div className="lp-reveal" style={{ marginBottom: 32 }}>
              <div className="lp-tile tint" style={{ padding: '32px 28px' }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--color-accent)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 12 }}>
                  Indian Insurance Company · Renewals
                </div>
                <h3 style={{ fontSize: '1.4rem', marginBottom: 12 }}>Policy renewals, without the missed calls.</h3>
                <p style={{ maxWidth: '52rem' }}>
                  Thousands of policies lapse every month because agents can't reach every policyholder in time.
                  A team of eight made renewal calls all day and still missed a third of them.
                </p>
                <ol style={{ margin: '20px 0 0', padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {[
                    'Calls every policyholder whose renewal is due — in their language',
                    'Answers their questions from approved policy content and confirms intent to renew',
                    'Passes on only the cases that need a human agent to close',
                  ].map((step, i) => (
                    <li key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13.5, color: 'var(--color-text-muted)' }}>
                      <span style={{ minWidth: 22, height: 22, borderRadius: 9999, background: 'var(--color-accent)', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700 }}>{i + 1}</span>
                      {step}
                    </li>
                  ))}
                </ol>
                <div style={{ display: 'flex', gap: 48, marginTop: 24, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--color-accent)' }}>3×</div>
                    <p style={{ margin: 0, fontSize: 13 }}>more policyholders reached per day</p>
                  </div>
                  <div>
                    <div style={{ fontSize: '2rem', fontWeight: 700, color: 'var(--color-accent)' }}>60%</div>
                    <p style={{ margin: 0, fontSize: 13 }}>lower cost per renewal call</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lp-tiles lp-reveal" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {RESULTS.map((r) => (
                <div key={r.tag} className="lp-tile">
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-accent)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 10 }}>{r.tag}</div>
                  <p style={{ margin: 0 }}>{r.title}</p>
                </div>
              ))}
            </div>
            <p className="lp-pricing-note" style={{ marginTop: 20 }}>Client names withheld. Figures from client deployments.</p>
          </div>
        </section>

        {/* Security */}
        <section id="security" className="lp-section alt">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <h2>Built to be trusted on your line.</h2>
            </div>
            <div className="lp-tiles lp-reveal" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {SECURITY.map((s) => (
                <div key={s.title} className="lp-tile">
                  <div className="lp-tile-icon"><s.icon size={19} /></div>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Getting Started */}
        <section id="getting-started" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <h2>Live in 6–8 weeks, set up for your business.</h2>
            </div>
            <div className="lp-tiles lp-reveal" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
              {TIMELINE.map((t, i) => (
                <div key={t.title} className="lp-tile">
                  <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--color-accent)', letterSpacing: '0.07em', textTransform: 'uppercase', marginBottom: 6 }}>{t.weeks}</div>
                  <div className="lp-step-num" style={{ width: 28, height: 28, fontSize: 13, marginBottom: 10 }}>{i + 1}</div>
                  <h3>{t.title}</h3>
                  <p>{t.text}</p>
                </div>
              ))}
            </div>

            <div className="lp-reveal" style={{ marginTop: 32, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              <div className="lp-tile tint">
                <h3>Hosted by Sash.Ai</h3>
                <p>Per-minute subscription. We host and manage it, and cost scales with your call volume.</p>
              </div>
              <div className="lp-tile">
                <h3>In your environment</h3>
                <p>Runs on your infrastructure, so call data stays with you. Monthly support retainer.</p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="lp-section alt">
          <div className="lp-container">
            <div className="lp-section-head center lp-reveal">
              <h2>Questions, answered.</h2>
            </div>
            <div className="lp-faq lp-reveal">
              {FAQS.map((f) => (
                <details key={f.q}>
                  <summary>
                    {f.q}
                    <Plus size={17} />
                  </summary>
                  <p className="lp-faq-body">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* CTA band */}
        <section className="lp-band">
          <div className="lp-container lp-reveal">
            <div className="lp-band-panel">
              <div className="lp-band-inner">
                <h2>Bring us one call type.</h2>
                <p>In a 30-minute demo, we'll run a live call in your language, on your use case.</p>
                <Link to="/login" className="lp-btn-invert">
                  Get started <ArrowRight size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <SaysureLogo size={24} />
          <nav className="lp-footer-links" aria-label="Footer">
            {NAV_LINKS.map((l) => (
              <a key={l.href} href={l.href}>{l.label}</a>
            ))}
            <Link to="/login">Sign in</Link>
          </nav>
          <span className="lp-footer-copy">Saysure by Sash.Ai · info@sashai.tech · © 2026 AIxplora Technologies Private Limited · Bengaluru</span>
        </div>
      </footer>
    </div>
  )
}
