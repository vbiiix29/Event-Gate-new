
import { useEffect, useState } from 'react'
import { supabase } from '../supabase'

export default function AdminGuards() {
  const [guards, setGuards] = useState([])
  const [name, setName] = useState('')
  const [expiry, setExpiry] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [createdGuard, setCreatedGuard] = useState(null)

  const getLocalDateTime = () => {
    const date = new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    return date.toISOString().slice(0, 16)
  }

  const loadGuards = async () => {
    const { data, error } = await supabase
      .from('gate_staff')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) throw error
    setGuards(data || [])
  }

  useEffect(() => {
    loadGuards().catch(err => setError(err.message))
  }, [])

  const createGuard = async e => {
    e.preventDefault()
    setError('')
    setMessage('')
    setCreatedGuard(null)

    if (password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    const expiryDate = new Date(expiry)

    if (!expiry || Number.isNaN(expiryDate.getTime()) || expiryDate <= new Date()) {
      setError('Select a valid future expiry date and time.')
      return
    }

    setLoading(true)

    try {
      const { data, error } = await supabase.functions.invoke(
        'manage-gate-staff',
        {
          body: {
            action: 'create',
            guard_name: name.trim(),
            expires_at: expiryDate.toISOString(),
            password
          }
        }
      )

      if (error) throw error
      if (!data?.success) {
        throw new Error(data?.error || 'Guard creation failed.')
      }

      setCreatedGuard(data.guard)
      setName('')
      setExpiry('')
      setPassword('')
      setConfirmPassword('')
      await loadGuards()
    } catch (err) {
      setError(err.message || 'Unable to create guard.')
    } finally {
      setLoading(false)
    }
  }

  const revokeGuard = async guard => {
    if (!window.confirm(`Revoke access for ${guard.guard_name}?`)) return

    setLoading(true)
    setError('')
    setMessage('')

    try {
      const { data, error } = await supabase.functions.invoke(
        'manage-gate-staff',
        {
          body: {
            action: 'revoke',
            guard_id: guard.id
          }
        }
      )

      if (error) throw error
      if (!data?.success) {
        throw new Error(data?.error || 'Revocation failed.')
      }

      setMessage(`Access revoked for ${guard.guard_name}.`)
      await loadGuards()
    } catch (err) {
      setError(err.message || 'Unable to revoke guard.')
    } finally {
      setLoading(false)
    }
  }

  const isActive = guard =>
    !guard.revoked_at && new Date(guard.expires_at) > new Date()

  return (
    <section className="admin-table-card">
      <div className="table-heading">
        <div>
          <h2>Guard Management</h2>
          <p>Create temporary gate accounts and control their access.</p>
        </div>
      </div>

      <form onSubmit={createGuard} className="form-grid" style={{ padding: 18 }}>
        <label className="field full">
          Guard name
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            placeholder="Enter guard name"
            required
            maxLength={100}
          />
        </label>

        <label className="field full">
          Account expiry date and time
          <input
            type="datetime-local"
            value={expiry}
            min={getLocalDateTime()}
            onChange={e => setExpiry(e.target.value)}
            required
          />
        </label>

        <label className="field full">
          Set guard password
          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Minimum 8 characters"
            minLength={8}
            autoComplete="new-password"
            required
          />
        </label>

        <label className="field full">
          Confirm password
          <input
            type="password"
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            placeholder="Enter password again"
            minLength={8}
            autoComplete="new-password"
            required
          />
        </label>

        <button
          className="button button-primary full"
          type="submit"
          disabled={loading || !name.trim() || !expiry || !password || !confirmPassword}
        >
          {loading ? 'Please wait...' : 'Create Guard Account'}
        </button>
      </form>

      {error && <p className="form-error">{error}</p>}
      {message && <p>{message}</p>}

      {createdGuard && (
        <div style={{ margin: 18, padding: 18, border: '1px solid #16a34a', borderRadius: 12 }}>
          <h3>Guard account created</h3>
          <p>Give these login details to the guard securely.</p>
          <p><b>Guard name:</b> {createdGuard.guard_name}</p>
          <p><b>Guard ID:</b> {createdGuard.guard_code}</p>
          <p><b>Position:</b> GATE</p>
          <p><b>Password:</b> Set by admin</p>
          <p><b>Expires:</b> {new Date(createdGuard.expires_at).toLocaleString('en-IN')}</p>
          <button
            type="button"
            className="button button-quiet"
            onClick={() => navigator.clipboard.writeText(
              `Guard ID: ${createdGuard.guard_code}`
            )}
          >
            Copy Guard ID
          </button>
        </div>
      )}

      <div style={{ padding: 18 }}>
        <h3>Registered guards ({guards.length})</h3>

        {guards.length === 0 ? (
          <p>No guard accounts created yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Guard</th>
                  <th>Guard ID</th>
                  <th>Expiry</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {guards.map(guard => (
                  <tr key={guard.id}>
                    <td><b>{guard.guard_name}</b></td>
                    <td className="mono">{guard.guard_code}</td>
                    <td>{new Date(guard.expires_at).toLocaleString('en-IN')}</td>
                    <td>
                      {isActive(guard)
                        ? 'Active'
                        : guard.revoked_at
                          ? 'Revoked'
                          : 'Expired'}
                    </td>
                    <td>
                      {isActive(guard) ? (
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={loading}
                          onClick={() => revokeGuard(guard)}
                        >
                          Revoke
                        </button>
                      ) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  )
}
