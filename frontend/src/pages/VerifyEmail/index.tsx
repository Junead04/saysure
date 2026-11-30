import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CheckCircle, XCircle, Loader } from 'lucide-react'

type Status = 'verifying' | 'success' | 'error'

export default function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const [status, setStatus] = useState<Status>('verifying')
  const [message, setMessage] = useState('')
  const navigate = useNavigate()

  useEffect(() => {
    const token = searchParams.get('token')
    if (!token) {
      setStatus('error')
      setMessage('Invalid verification link.')
      return
    }

    fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.detail || 'Verification failed.')
        setStatus('success')
      })
      .catch((err) => {
        setStatus('error')
        setMessage(err.message)
      })
  }, [searchParams])

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--color-bg-primary)' }}>
      <div style={{ maxWidth: 440, width: '100%', padding: 48, background: 'var(--color-bg-secondary)', border: '1px solid var(--color-border)', borderRadius: 16, textAlign: 'center' }}>

        {status === 'verifying' && (
          <>
            <Loader size={48} color="var(--color-accent)" style={{ margin: '0 auto 24px', animation: 'spin 0.8s linear infinite' }} />
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Verifying your email...</h2>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: 14 }}>Please wait a moment.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <CheckCircle size={48} color="var(--color-accent)" style={{ margin: '0 auto 24px' }} />
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Email verified!</h2>
            <p style={{ color: 'var(--color-text-secondary)', marginBottom: 32, fontSize: 14 }}>
              Your account is now active. You can sign in to your workspace.
            </p>
            <button
              className="btn-primary"
              style={{ width: '100%', padding: '12px 20px', justifyContent: 'center' }}
              onClick={() => navigate('/login')}
            >
              Go to Sign In
            </button>
          </>
        )}

        {status === 'error' && (
          <>
            <XCircle size={48} color="var(--color-danger)" style={{ margin: '0 auto 24px' }} />
            <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>Verification failed</h2>
            <p style={{ color: 'var(--color-text-secondary)', marginBottom: 32, fontSize: 14 }}>{message}</p>
            <button
              className="btn-secondary"
              style={{ width: '100%', padding: '12px 20px', justifyContent: 'center' }}
              onClick={() => navigate('/login')}
            >
              Back to Sign In
            </button>
          </>
        )}

      </div>
    </div>
  )
}
