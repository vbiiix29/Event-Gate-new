
import { useEffect, useRef, useState } from 'react'
import { Html5QrcodeScanner } from 'html5-qrcode'
import { supabase } from '../supabase'

export default function Gate() {
  const [guardId, setGuardId] = useState('')
  const [password, setPassword] = useState('')
  const [guard, setGuard] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [scanning, setScanning] = useState(false)
  const scannerRef = useRef(null)
  const busyRef = useRef(false)

  const login = async e => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { data, error } = await supabase.functions.invoke(
        'gate-login',
        {
          body: {
            guard_id: guardId.trim().toUpperCase(),
            password
          }
        }
      )

      if (error) throw error
      if (!data?.success || !data?.session) {
        throw new Error(data?.error || 'Login failed.')
      }

      const { error: sessionError } = await supabase.auth.setSession({
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token
      })

      if (sessionError) throw sessionError

      setGuard(data.guard)
      setPassword('')
    } catch (err) {
      setError(err.message || 'Unable to log in.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!guard) return

    const scanner = new Html5QrcodeScanner(
      'gate-qr-reader',
      {
        fps: 10,
        qrbox: { width: 250, height: 250 },
        aspectRatio: 1
      },
      false
    )

    scannerRef.current = scanner

    scanner.render(
      async decodedText => {
        if (busyRef.current) return

        busyRef.current = true
        setScanning(true)
        setResult(null)

        try {
          const { data, error } = await supabase.rpc(
            'gate_validate_and_checkin',
            { p_qr_payload: decodedText }
          )

          if (error) throw error
          setResult(data)
        } catch (err) {
          setResult({
            success: false,
            result: 'error',
            message: err.message || 'Scan failed.'
          })
        } finally {
          setScanning(false)
          window.setTimeout(() => {
            busyRef.current = false
          }, 1500)
        }
      },
      () => {}
    )

    return () => {
      scanner.clear().catch(() => {})
      scannerRef.current = null
    }
  }, [guard])

  const logout = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.clear()
      } catch {}
      scannerRef.current = null
    }

    await supabase.auth.signOut()
    setGuard(null)
    setResult(null)
    setError('')
    busyRef.current = false
  }

  return (
    <main style={{
      minHeight: '100vh',
      background: '#0b1120',
      color: '#fff',
      padding: '24px 16px',
      fontFamily: 'Arial, sans-serif'
    }}>
      <div style={{
        maxWidth: 520,
        margin: '0 auto'
      }}>
        <header style={{
          textAlign: 'center',
          marginBottom: 28
        }}>
          <div style={{
            fontSize: 13,
            letterSpacing: 3,
            color: '#94a3b8'
          }}>
            EVENT GATE
          </div>
          <h1 style={{ margin: '10px 0 5px' }}>
            Entry Control
          </h1>
          <p style={{ color: '#94a3b8', margin: 0 }}>
            Secure attendee verification
          </p>
        </header>

        {!guard ? (
          <section style={{
            background: '#172033',
            padding: 22,
            borderRadius: 16
          }}>
            <h2 style={{ marginTop: 0 }}>Guard Login</h2>

            <form onSubmit={login}>
              <label style={{ display: 'block', marginBottom: 15 }}>
                Guard ID
                <input
                  value={guardId}
                  onChange={e => setGuardId(e.target.value)}
                  placeholder="GATE-001"
                  autoCapitalize="characters"
                  required
                  style={inputStyle}
                />
              </label>

              <label style={{ display: 'block', marginBottom: 15 }}>
                Temporary Password
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                  style={inputStyle}
                />
              </label>

              {error && <p style={errorStyle}>{error}</p>}

              <button
                type="submit"
                disabled={loading}
                style={buttonStyle}
              >
                {loading ? 'Signing in...' : 'Login to Gate'}
              </button>
            </form>
          </section>
        ) : (
          <>
            <section style={{
              background: '#172033',
              padding: 18,
              borderRadius: 16,
              marginBottom: 18
            }}>
              <div style={{ color: '#94a3b8', fontSize: 12 }}>
                LOGGED IN GUARD
              </div>
              <h2 style={{ margin: '6px 0' }}>{guard.name}</h2>
              <div style={{ color: '#cbd5e1' }}>
                {guard.guard_id} · {guard.position}
              </div>
              <div style={{
                color: '#94a3b8',
                fontSize: 12,
                marginTop: 8
              }}>
                Access expires: {new Date(guard.expires_at).toLocaleString()}
              </div>
            </section>

            <section style={{
              background: '#172033',
              padding: 16,
              borderRadius: 16,
              marginBottom: 18
            }}>
              <h2 style={{ marginTop: 0 }}>Scan Ticket QR</h2>
              <div id="gate-qr-reader" />
              {scanning && (
                <p style={{ color: '#93c5fd' }}>Checking ticket...</p>
              )}
            </section>

            {result && (
              <section style={{
                background: result.success ? '#064e3b' : '#7f1d1d',
                padding: 20,
                borderRadius: 16,
                marginBottom: 18
              }}>
                <h2 style={{ marginTop: 0 }}>
                  {result.success ? 'ENTRY APPROVED' : 'ENTRY REJECTED'}
                </h2>
                <p>{result.message}</p>

                {result.success && result.attendee && (
                  <div style={{
                    borderTop: '1px solid #ffffff44',
                    paddingTop: 12,
                    lineHeight: 1.8
                  }}>
                    <div><strong>Name:</strong> {result.attendee.name}</div>
                    <div><strong>Ticket:</strong> {result.attendee.ticket_id}</div>
                    <div><strong>Package:</strong> {result.attendee.package}</div>
                    <div><strong>People:</strong> {result.attendee.people ?? 'Not recorded'}</div>
                  </div>
                )}
              </section>
            )}

            <button onClick={logout} style={{
              ...buttonStyle,
              background: '#334155'
            }}>
              Logout
            </button>
          </>
        )}
      </div>
    </main>
  )
}

const inputStyle = {
  display: 'block',
  boxSizing: 'border-box',
  width: '100%',
  marginTop: 8,
  padding: 14,
  borderRadius: 8,
  border: '1px solid #475569',
  background: '#0f172a',
  color: '#fff',
  fontSize: 16
}

const buttonStyle = {
  width: '100%',
  padding: 15,
  border: 0,
  borderRadius: 9,
  background: '#2563eb',
  color: '#fff',
  fontSize: 16,
  fontWeight: 700,
  cursor: 'pointer'
}

const errorStyle = {
  color: '#fca5a5',
  fontSize: 14
}

