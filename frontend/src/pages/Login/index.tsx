import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Mail, Lock, Eye, EyeOff, ArrowRight, User } from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { authApi } from '../../api/auth'
import LiveCallDemo from '../../components/LiveCallDemo'
import VoxletLogo from '../../components/VoxletLogo'

const PERSONAL_EMAIL_DOMAINS = new Set([
  'gmail.com', 'googlemail.com',
  'yahoo.com', 'yahoo.co.uk', 'yahoo.co.in', 'yahoo.fr', 'yahoo.de',
  'outlook.com', 'hotmail.com', 'hotmail.co.uk', 'live.com', 'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'aol.com',
  'protonmail.com', 'proton.me', 'pm.me',
  'zoho.com',
  'mail.com', 'email.com',
  'yandex.com', 'yandex.ru',
  'gmx.com', 'gmx.net', 'gmx.de',
  'rediffmail.com',
  'inbox.com',
  'fastmail.com',
  'tutanota.com',
  'yopmail.com', 'mailinator.com', 'guerrillamail.com', 'tempmail.com',
])

function isPersonalEmail(email: string): boolean {
  const domain = email.split('@')[1]?.toLowerCase()
  return !!domain && PERSONAL_EMAIL_DOMAINS.has(domain)
}

export default function LoginPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [searchParams] = useSearchParams()
  const [isSignUp, setIsSignUp] = useState(searchParams.get('signup') === '1')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [loading, setLoading] = useState(false)
  const [otpEmail, setOtpEmail] = useState('')  // set after successful signup → triggers OTP screen
  const [otp, setOtp] = useState('')
  const [otpLoading, setOtpLoading] = useState(false)
  const [otpError, setOtpError] = useState('')
  const [resendLoading, setResendLoading] = useState(false)
  const [resendMsg, setResendMsg] = useState('')
  const navigate = useNavigate()
  const { login, signup } = useAuthStore()

  const handleEmailBlur = () => {
    setEmailError('')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    setLoading(true)
    try {
      if (isSignUp) {
        await signup(name, email, password)
        setOtpEmail(email)
      } else {
        await login(email, password)
        navigate('/dashboard')
      }
    } catch (err: any) {
      setError(err.detail || err.message || 'Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setOtpError('')
    setOtpLoading(true)
    try {
      const data: any = await authApi.verifyOtp(otpEmail, otp.trim())
      const { setAccessToken } = await import('../../api/client')
      const { tenantApi } = await import('../../api/tenant')
      setAccessToken(data.access_token)
      const me = await tenantApi.getMe()
      useAuthStore.setState({ tenant: me })
      navigate('/onboarding')
    } catch (err: any) {
      setOtpError(err.detail || err.message || 'Invalid OTP.')
    } finally {
      setOtpLoading(false)
    }
  }

  const handleResendOtp = async () => {
    setResendLoading(true)
    setResendMsg('')
    try {
      await authApi.resendOtp(otpEmail)
      setResendMsg('New code sent!')
    } catch (err: any) {
      setResendMsg(err.detail || err.message || 'Failed to resend.')
    } finally {
      setResendLoading(false)
    }
  }

  if (otpEmail) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-bg-primary)' }}>
        <div style={{ maxWidth: 400, width: '100%', padding: 48, background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 16, textAlign: 'center' }}>
          <Mail size={40} color="var(--color-accent)" style={{ margin: '0 auto 20px' }} />
          <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Enter verification code</h2>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 14, marginBottom: 4 }}>
            We sent a 6-digit code to
          </p>
          <p style={{ fontWeight: 600, marginBottom: 28, fontSize: 14 }}>{otpEmail}</p>

          <form onSubmit={handleVerifyOtp}>
            <input
              className="input-field"
              type="text"
              inputMode="numeric"
              placeholder="000000"
              maxLength={6}
              value={otp}
              onChange={e => { setOtp(e.target.value.replace(/\D/g, '')); setOtpError('') }}
              style={{ textAlign: 'center', fontSize: 28, fontWeight: 700, letterSpacing: 10, marginBottom: 16 }}
              autoFocus
            />
            {otpError && (
              <div style={{ padding: '8px 12px', background: 'var(--color-danger-light)', border: '1px solid var(--color-danger)', borderRadius: 8, marginBottom: 12, fontSize: 13, color: 'var(--color-danger)' }}>
                {otpError}
              </div>
            )}
            <button
              className="btn-primary"
              type="submit"
              disabled={otpLoading || otp.length !== 6}
              style={{ width: '100%', padding: '12px 20px', justifyContent: 'center', opacity: otpLoading || otp.length !== 6 ? 0.7 : 1 }}
            >
              {otpLoading ? 'Verifying...' : 'Verify & Continue'}
              {!otpLoading && <ArrowRight size={16} />}
            </button>
          </form>

          <div style={{ marginTop: 20, fontSize: 13, color: 'var(--color-text-secondary)' }}>
            Didn't receive it?{' '}
            <button
              onClick={handleResendOtp}
              disabled={resendLoading}
              style={{ background: 'none', border: 'none', color: 'var(--color-accent)', cursor: 'pointer', fontWeight: 600, fontSize: 13 }}
            >
              {resendLoading ? 'Sending...' : 'Resend code'}
            </button>
            {resendMsg && <span style={{ marginLeft: 8, color: 'var(--color-accent)' }}>{resendMsg}</span>}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        background: 'var(--color-bg-primary)',
      }}
    >
      {/* Left Panel - Branding */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 60,
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Background glow */}
        <div
          style={{
            position: 'absolute',
            width: 500,
            height: 500,
            borderRadius: '50%',
            background: 'radial-gradient(circle, var(--color-accent-medium) 0%, transparent 70%)',
            top: '30%',
            left: '30%',
            transform: 'translate(-50%, -50%)',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            width: 300,
            height: 300,
            borderRadius: '50%',
            background: 'radial-gradient(circle, var(--color-info-light) 0%, transparent 70%)',
            bottom: '20%',
            right: '20%',
            pointerEvents: 'none',
          }}
        />

        <div style={{ position: 'relative', zIndex: 1, maxWidth: 480, textAlign: 'center' }}>
          <div style={{ display: 'flex', justifyContent: 'center', margin: '0 auto 32px' }}>
            <LiveCallDemo />
          </div>

          {/* Feature pills */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
            {['Live voice AI', 'ServiceNow ticketing', 'Call transcripts', 'Per-second billing'].map(
              (f) => (
                <span
                  key={f}
                  style={{
                    padding: '6px 14px',
                    background: 'var(--color-accent-light)',
                    border: '1px solid var(--color-border)',
                    borderRadius: 20,
                    fontSize: 13,
                    color: 'var(--color-accent-hover)',
                  }}
                >
                  {f}
                </span>
              )
            )}
          </div>
        </div>
      </div>

      {/* Right Panel - Form */}
      <div
        style={{
          width: 520,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: 60,
          background: 'var(--color-bg-secondary)',
          borderLeft: '1px solid var(--color-border)',
        }}
      >
        <div style={{ maxWidth: 380 }}>
          <div style={{ marginBottom: 28 }}>
            <VoxletLogo size={30} />
          </div>
          <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 8 }}>
            {isSignUp ? 'Create your account' : 'Welcome back'}
          </h2>
          <p style={{ color: 'var(--color-text-secondary)', marginBottom: 32, fontSize: 15 }}>
            {isSignUp
              ? 'Start automating your customer calls with AI'
              : 'Sign in to your Saysure workspace'}
          </p>

          <form onSubmit={handleSubmit}>
            {isSignUp && (
              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                  Full Name
                </label>
                <div style={{ position: 'relative' }}>
                  <User size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                  <input className="input-field" type="text" placeholder="John Doe" style={{ paddingLeft: 38 }} value={name} onChange={e => setName(e.target.value)} required />
                </div>
              </div>
            )}

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                {isSignUp ? 'Work Email' : 'Email Address'}
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                <input
                  className="input-field"
                  type="email"
                  placeholder="you@company.com"
                  style={{ paddingLeft: 38, borderColor: emailError ? 'var(--color-danger)' : undefined }}
                  value={email}
                  onChange={e => { setEmail(e.target.value); if (emailError) setEmailError('') }}
                  onBlur={handleEmailBlur}
                  required
                />
              </div>
              {emailError && (
                <p style={{ marginTop: 6, fontSize: 12, color: 'var(--color-danger)' }}>{emailError}</p>
              )}
            </div>

            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6, color: 'var(--color-text-secondary)' }}>
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-muted)' }} />
                <input className="input-field" type={showPassword ? 'text' : 'password'} placeholder="••••••••" style={{ paddingLeft: 38, paddingRight: 38 }} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
                <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {error && (
              <div style={{ padding: '10px 14px', background: 'var(--color-danger-light)', border: '1px solid var(--color-danger)', borderRadius: 8, marginBottom: 16, fontSize: 13, color: 'var(--color-danger)' }}>
                {error}
              </div>
            )}

            <button className="btn-primary" style={{ width: '100%', padding: '12px 20px', opacity: loading ? 0.7 : 1 }} type="submit" disabled={loading}>
              {loading ? 'Please wait...' : (isSignUp ? 'Create Account' : 'Sign In')}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>

          <p style={{ marginTop: 24, textAlign: 'center', fontSize: 14, color: 'var(--color-text-secondary)' }}>
            {isSignUp ? 'Already have an account? ' : "Don't have an account? "}
            <button
              onClick={() => { setIsSignUp(!isSignUp); setError(''); setEmailError('') }}
              style={{ background: 'none', border: 'none', color: 'var(--color-accent)', cursor: 'pointer', fontWeight: 600, fontSize: 14 }}
            >
              {isSignUp ? 'Sign in' : 'Sign up'}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}
