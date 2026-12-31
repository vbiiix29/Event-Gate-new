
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
  const [scannerReady, setScannerReady] = useState(false)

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

    let mounted = true

    const scanner = new Html5QrcodeScanner(
      'gate-qr-reader',
      {
        fps: 10,
        qrbox: { width: 260, height: 260 },
        aspectRatio: 1,
        rememberLastUsedCamera: true,
        showTorchButtonIfSupported: true
      },
      false
    )

    scannerRef.current = scanner

    scanner.render(
      async decodedText => {
        if (busyRef.current) return

        // Lock before pausing or making any network request.
        busyRef.current = true

        try {
          scanner.pause(true)
        } catch (err) {
          console.warn('Scanner pause:', err)
        }

        if (!mounted) return

        setScanning(true)
        setResult(null)

        try {
          const { data, error } = await supabase.rpc(
            'gate_validate_and_checkin',
            { p_qr_payload: decodedText }
          )

          if (error) throw error

          if (mounted) {
            setResult(data || {
              success: false,
              message: 'No validation response received.'
            })
          }
        } catch (err) {
          if (mounted) {
            setResult({
              success: false,
              result: 'error',
              message: err.message || 'Scan failed.'
            })
          }
        } finally {
          if (mounted) setScanning(false)
        }
      },
      () => {}
    )

    setScannerReady(true)

    return () => {
      mounted = false
      busyRef.current = false
      setScannerReady(false)

      scanner.clear().catch(() => {})

      if (scannerRef.current === scanner) {
        scannerRef.current = null
      }
    }
  }, [guard])

  const nextScan = () => {
    if (!scannerRef.current || !busyRef.current) return

    try {
      scannerRef.current.resume()
      busyRef.current = false
      setResult(null)
    } catch (err) {
      console.error('Unable to resume scanner:', err)
      setResult({
        success: false,
        message: 'Camera could not restart. Please refresh the page.'
      })
    }
  }

  const logout = async () => {
    busyRef.current = false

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
    setScanning(false)
    setScannerReady(false)
  }

  const approved = result?.success === true

  return (
    <main className="gate-page">
      <style>{`
        * {
          box-sizing: border-box;
        }

        .gate-page {
          min-height: 100vh;
          background: #080d19;
          color: #f8fafc;
          padding: 18px 14px 35px;
          font-family: Arial, sans-serif;
        }

        .gate-container {
          max-width: 540px;
          margin: 0 auto;
        }

        .gate-header {
          text-align: center;
          margin: 8px 0 24px;
        }

        .gate-brand {
          color: #60a5fa;
          font-size: 12px;
          font-weight: 800;
          letter-spacing: 4px;
        }

        .gate-card {
          background: #121c2e;
          border: 1px solid #26364e;
          border-radius: 18px;
          padding: 18px;
          margin-bottom: 16px;
        }

        .gate-input {
          width: 100%;
          padding: 15px;
          margin-top: 8px;
          border-radius: 10px;
          border: 1px solid #3b4b63;
          background: #0b1424;
          color: white;
          font-size: 16px;
          outline: none;
        }

        .gate-button {
          width: 100%;
          border: 0;
          border-radius: 11px;
          padding: 16px;
          color: white;
          background: #2563eb;
          font-size: 16px;
          font-weight: 800;
          cursor: pointer;
        }

        .gate-button:disabled {
          opacity: .55;
          cursor: not-allowed;
        }

        .gate-secondary {
          background: #334155;
        }

        .gate-status {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 12px;
          border-radius: 10px;
          background: #0b1424;
          color: #bfdbfe;
          font-size: 13px;
          margin-bottom: 14px;
        }

        .gate-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #22c55e;
          flex-shrink: 0;
        }

        #gate-qr-reader {
          width: 100%;
          overflow: hidden;
          border: 1px solid #334155;
          border-radius: 14px;
          background: #080d19;
          padding: 8px;
        }

        #gate-qr-reader video {
          border-radius: 10px;
          object-fit: cover;
        }

        #gate-qr-reader__dashboard_section_csr button,
        #gate-qr-reader__dashboard_section_swaplink {
          border-radius: 8px !important;
          padding: 9px 12px !important;
          margin: 5px !important;
          cursor: pointer;
        }

        #gate-qr-reader__dashboard_section_csr select {
          max-width: 100%;
          padding: 8px;
          border-radius: 7px;
        }

        #gate-qr-reader__scan_region {
          min-height: 250px;
        }

        #gate-qr-reader img {
          max-width: 100%;
        }

        .gate-hint {
          text-align: center;
          color: #94a3b8;
          font-size: 13px;
          line-height: 1.5;
          margin: 12px 0 0;
        }

        .gate-overlay {
          position: fixed;
          inset: 0;
          z-index: 9999;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          background: rgba(3, 7, 18, .96);
          overflow-y: auto;
        }

        .gate-popup {
          width: 100%;
          max-width: 440px;
          border-radius: 24px;
          padding: 28px 22px;
          text-align: center;
          box-shadow: 0 25px 80px rgba(0,0,0,.5);
          animation: gateAppear .2s ease-out;
        }

        .gate-popup-approved {
          background: linear-gradient(160deg, #064e3b, #052e24);
          border: 1px solid #16a34a;
        }

        .gate-popup-rejected {
          background: linear-gradient(160deg, #7f1d1d, #3f1019);
          border: 1px solid #dc2626;
        }

        .gate-result-icon {
          width: 76px;
          height: 76px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 18px;
          font-size: 43px;
          font-weight: 900;
          background: rgba(255,255,255,.13);
          border: 2px solid rgba(255,255,255,.45);
        }

        .gate-result-title {
          font-size: 27px;
          font-weight: 900;
          margin: 0 0 12px;
          letter-spacing: .5px;
        }

        .gate-result-message {
          font-size: 15px;
          line-height: 1.5;
          color: #f1f5f9;
          margin-bottom: 20px;
          overflow-wrap: anywhere;
        }

        .gate-details {
          text-align: left;
          background: rgba(0,0,0,.17);
          padding: 12px 15px;
          border-radius: 13px;
          margin-top: 15px;
        }

        .gate-detail {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 11px 0;
          border-bottom: 1px solid #ffffff25;
          font-size: 14px;
        }

        .gate-detail:last-child {
          border-bottom: 0;
        }

        .gate-detail span:last-child {
          font-weight: 800;
          text-align: right;
          overflow-wrap: anywhere;
        }

        .gate-next {
          background: white;
          color: #0f172a;
          margin-top: 23px;
          font-size: 17px;
          padding: 19px;
          border-radius: 13px;
        }

        .gate-next:active {
          transform: scale(.98);
        }

        .gate-popup-hint {
          color: #ffffffbb;
          font-size: 12px;
          margin: 15px 0 0;
        }

        .gate-loading-icon {
          font-size: 42px;
          margin-bottom: 12px;
        }

        @keyframes gateAppear {
          from {
            opacity: 0;
            transform: scale(.96);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }

        @media (max-width: 380px) {
          .gate-page {
            padding-left: 10px;
            padding-right: 10px;
          }

          .gate-card {
            padding: 13px;
          }

          .gate-result-title {
            font-size: 23px;
          }

          .gate-popup {
            padding: 23px 16px;
          }
        }
      `}</style>

      <div className="gate-container">
        <header className="gate-header">
          <div className="gate-brand">EVENT GATE</div>
          <h1 style={{ margin: '9px 0 5px', fontSize: 27 }}>
            Entry Control
          </h1>
          <p style={{ color: '#94a3b8', margin: 0, fontSize: 14 }}>
            Secure attendee verification
          </p>
        </header>

        {!guard ? (
          <section className="gate-card">
            <h2 style={{ marginTop: 0 }}>Guard Login</h2>

            <form onSubmit={login}>
              <label>
                Guard ID
                <input
                  className="gate-input"
                  value={guardId}
                  onChange={e => setGuardId(e.target.value)}
                  placeholder="GATE-001"
                  autoCapitalize="characters"
                  required
                />
              </label>

              <label style={{ display: 'block', marginTop: 16 }}>
                Password
                <input
                  className="gate-input"
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter password"
                  required
                />
              </label>

              {error && (
                <p style={{ color: '#fca5a5' }}>{error}</p>
              )}

              <button
                className="gate-button"
                type="submit"
                disabled={loading}
                style={{ marginTop: 20 }}
              >
                {loading ? 'Signing in...' : 'LOGIN TO GATE'}
              </button>
            </form>
          </section>
        ) : (
          <>
            <section className="gate-card">
              <div style={{
                color: '#60a5fa',
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: 2
              }}>
                LOGGED IN GUARD
              </div>

              <h2 style={{ margin: '8px 0 5px' }}>
                {guard.name}
              </h2>

              <div style={{ color: '#cbd5e1', fontSize: 14 }}>
                {guard.guard_id} · {guard.position}
              </div>

              <div style={{
                color: '#94a3b8',
                fontSize: 12,
                marginTop: 10
              }}>
                Access expires: {new Date(guard.expires_at).toLocaleString()}
              </div>
            </section>

            {/* Keep scanner mounted even when result popup is open. */}
            <section className="gate-card">
              <h2 style={{ margin: '0 0 15px' }}>
                Ticket Scanner
              </h2>

              <div className="gate-status">
                <span className="gate-dot" />
                {scanning
                  ? 'Verifying ticket. Please wait...'
                  : result
                    ? 'Ticket checked. Scanner paused.'
                    : 'Scanner ready. Position QR inside the frame.'}
              </div>

              <div id="gate-qr-reader" />

              <p className="gate-hint">
                Scan one ticket at a time. The camera pauses automatically
                after detecting a QR code.
              </p>
            </section>

            <button
              className="gate-button gate-secondary"
              onClick={logout}
              disabled={scanning}
            >
              LOGOUT
            </button>

            {scanning && (
              <div className="gate-overlay">
                <div className="gate-popup gate-popup-approved">
                  <div className="gate-loading-icon">⏳</div>
                  <h2 className="gate-result-title">VERIFYING TICKET</h2>
                  <p className="gate-result-message">
                    Please wait while the ticket is checked.
                  </p>
                </div>
              </div>
            )}

            {result && (
              <div className="gate-overlay">
                <section className={`gate-popup ${
                  approved
                    ? 'gate-popup-approved'
                    : 'gate-popup-rejected'
                }`}>
                  <div className="gate-result-icon">
                    {approved ? '✓' : '✕'}
                  </div>

                  <h2 className="gate-result-title">
                    {approved ? 'ENTRY APPROVED' : 'ENTRY REJECTED'}
                  </h2>

                  <p className="gate-result-message">
                    {result.message || 'Ticket validation completed.'}
                  </p>

                  {approved && result.attendee && (
                    <div className="gate-details">
                      <div className="gate-detail">
                        <span>Customer</span>
                        <span>{result.attendee.name || 'Not recorded'}</span>
                      </div>

                      <div className="gate-detail">
                        <span>Ticket ID</span>
                        <span>{result.attendee.ticket_id || '—'}</span>
                      </div>

                      <div className="gate-detail">
                        <span>Package</span>
                        <span>{result.attendee.package || '—'}</span>
                      </div>

                      <div className="gate-detail">
                        <span>Total People</span>
                        <span>{result.attendee.people ?? 'Not recorded'}</span>
                      </div>
                    </div>
                  )}

                  <button
                    className="gate-button gate-next"
                    onClick={nextScan}
                    disabled={!scannerReady}
                  >
                    NEXT SCAN →
                  </button>

                  <p className="gate-popup-hint">
                    Scanner is paused. Press Next Scan when the next
                    attendee is ready.
                  </p>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  )
}
