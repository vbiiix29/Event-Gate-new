
import { useEffect, useState } from 'react'
import Topbar from './components/Topbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import BookingStatus from './pages/BookingStatus'
import Admin from './pages/Admin'
import Gate from './pages/Gate'
import { eventConfig } from './data/event'
import { supabase } from './supabase'

export default function App() {
  const isGateRoute = window.location.pathname.replace(/\/+$/, '') === '/gate'

  const [page, setPage] = useState('home')
  const [bookings, setBookings] = useState([])
  const [session, setSession] = useState(null)
  const [admin, setAdmin] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadBookings = async () => {
    const { data, error } = await supabase
      .from('bookings')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error

    setBookings(data.map(b => ({
      id: b.booking_reference,
      name: b.customer_name,
      phone: b.phone,
      email: b.email || '',
      packageName: b.package_name,
      packageId: b.package_id,
      groupSize: b.group_size,
      amount: b.amount,
      utr: b.utr || '',
      proofName: b.proof_file_name || '',
      proofFilePath: b.proof_file_path || '',
      status: b.status,
      createdAt: b.created_at
    })))
  }

  const checkAdmin = async currentSession => {
    if (!currentSession) {
      setAdmin(false)
      return
    }

    const { data, error } = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', currentSession.user.id)
      .maybeSingle()

    if (error) throw error

    setAdmin(!!data)

    if (data) {
      await loadBookings()
    }
  }

  useEffect(() => {
    let mounted = true

    const start = async () => {
      const { data, error } = await supabase.auth.getSession()

      if (error) {
        if (mounted) setError(error.message)
        if (mounted) setLoading(false)
        return
      }

      if (mounted) {
        setSession(data.session)

        if (!isGateRoute) {
          try {
            await checkAdmin(data.session)
          } catch (err) {
            if (mounted) setError(err.message)
          }
        }
      }

      if (mounted) setLoading(false)
    }

    start()

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession)

        if (!newSession) {
          setAdmin(false)
          setBookings([])
        }
      }
    )

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const login = async e => {
    e.preventDefault()
    setError('')
    setLoading(true)

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    })

    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }

    try {
      await checkAdmin(data.session)

      const { data: adminRecord } = await supabase
        .from('admin_users')
        .select('user_id')
        .eq('user_id', data.user.id)
        .maybeSingle()

      if (!adminRecord) {
        await supabase.auth.signOut()
        setSession(null)
        setAdmin(false)
        setError('This account is not authorised as an admin.')
        setLoading(false)
        return
      }

      setPage('admin')
    } catch (err) {
      setError(err.message)
    }

    setLoading(false)
  }

  const logout = async () => {
    await supabase.auth.signOut()
    setSession(null)
    setAdmin(false)
    setBookings([])
    setPage('home')
  }

  if (isGateRoute) {
    return <Gate />
  }

  return (
    <div className="app-shell">
      <Topbar
        page={page}
        setPage={setPage}
        brandName={eventConfig.brandName}
      />

      {page === 'home' && (
        <Home
          bookings={bookings}
          setBookings={setBookings}
          setPage={setPage}
        />
      )}

      {page === 'status' && (
        <BookingStatus bookings={bookings} />
      )}

      {page === 'admin' && (
        loading ? (
          <main className="admin-page">
            <h2>Loading admin...</h2>
          </main>
        ) : !session || !admin ? (
          <main className="admin-page">
            <div className="form-panel">
              <div className="form-heading">
                <span className="step-label">ADMIN ACCESS</span>
                <h3>Admin login</h3>
                <p>Sign in with your registered admin account.</p>
              </div>

              <form onSubmit={login} className="form-grid">
                <label className="field full">
                  Email
                  <input
                    type="email"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    required
                    placeholder="Admin email"
                  />
                </label>

                <label className="field full">
                  Password
                  <input
                    type="password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    required
                    placeholder="Admin password"
                  />
                </label>

                {error && (
                  <p className="form-error full">{error}</p>
                )}

                <button
                  className="button button-primary full"
                  type="submit"
                  disabled={loading}
                >
                  {loading ? 'Please wait...' : 'Login'}
                </button>
              </form>
            </div>
          </main>
        ) : (
          <Admin
            bookings={bookings}
            setBookings={setBookings}
            onLogout={logout}
          />
        )
      )}

      <Footer brandName={eventConfig.brandName} />
    </div>
  )
}
