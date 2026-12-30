
import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  Check,
  CircleDollarSign,
  Clock3,
  Search,
  Ticket,
  X
} from 'lucide-react'
import { formatINR } from '../data/event'
import { supabase } from '../supabase'

export default function Admin({ bookings, setBookings, onLogout }) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState('all')
  const [selected, setSelected] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [proofUrl, setProofUrl] = useState('')
  const [proofLoading, setProofLoading] = useState(false)
  const [proofError, setProofError] = useState('')

  useEffect(() => {
    let active = true

    const loadProof = async () => {
      setProofUrl('')
      setProofError('')

      if (!selected?.proofFilePath) return

      setProofLoading(true)

      const { data, error } = await supabase.storage
        .from('payment-proofs')
        .createSignedUrl(selected.proofFilePath, 300)

      if (!active) return

      if (error) {
        setProofError(error.message || 'Unable to load screenshot.')
      } else {
        setProofUrl(data.signedUrl)
      }

      setProofLoading(false)
    }

    loadProof()

    return () => {
      active = false
    }
  }, [selected])

  const filtered = useMemo(
    () =>
      bookings.filter(
        b =>
          (tab === 'all' || b.status.toLowerCase().startsWith(tab)) &&
          `${b.name} ${b.id} ${b.phone}`
            .toLowerCase()
            .includes(query.toLowerCase())
      ),
    [bookings, query, tab]
  )

  const updateStatus = async (id, status) => {
    setSaving(true)
    setError('')

    try {
      const { error: dbError } = await supabase
        .from('bookings')
        .update({ status })
        .eq('booking_reference', id)

      if (dbError) throw dbError

      setBookings(old =>
        old.map(b => (b.id === id ? { ...b, status } : b))
      )

      setSelected(null)
    } catch (err) {
      setError(err.message || 'Unable to update booking.')
    } finally {
      setSaving(false)
    }
  }

  const pending = bookings.filter(
    b => b.status === 'Pending verification'
  ).length

  const approved = bookings.filter(
    b => b.status === 'Approved'
  ).length

  const revenue = bookings
    .filter(b => b.status === 'Approved')
    .reduce((sum, b) => sum + Number(b.amount), 0)

  const rejected = bookings.filter(
    b => b.status === 'Rejected'
  ).length

  return (
    <main className="admin-page">
      <div className="admin-header">
        <button className="button button-quiet" onClick={onLogout}>
          Logout
        </button>

        <div>
          <span className="eyebrow">EVENT CONTROL CENTRE</span>
          <h1>Overview<span>.</span></h1>
          <p>Manage and review customer bookings.</p>
        </div>

        <div className="demo-admin-badge">
          <Activity size={16} /> ADMIN PANEL
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="metric-grid">
        <div className="metric-card">
          <span><Ticket /> Total bookings</span>
          <strong>{bookings.length}</strong>
          <small>Saved in Supabase</small>
        </div>

        <div className="metric-card">
          <span><Clock3 /> Pending review</span>
          <strong>{pending}</strong>
          <small>Awaiting verification</small>
        </div>

        <div className="metric-card">
          <span><Check /> Approved</span>
          <strong>{approved}</strong>
          <small>Approved bookings</small>
        </div>

        <div className="metric-card">
          <span><CircleDollarSign /> Approved value</span>
          <strong>₹{formatINR(revenue)}</strong>
          <small>Approved booking amount</small>
        </div>
      </div>

      <section className="admin-table-card">
        <div className="table-heading">
          <div>
            <h2>Bookings</h2>
            <p>Review and update customer bookings.</p>
          </div>

          <label className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search name, phone or ID"
            />
          </label>
        </div>

        <div className="table-tabs">
          <button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>
            All ({bookings.length})
          </button>
          <button className={tab === 'pending' ? 'active' : ''} onClick={() => setTab('pending')}>
            Pending ({pending})
          </button>
          <button className={tab === 'approved' ? 'active' : ''} onClick={() => setTab('approved')}>
            Approved ({approved})
          </button>
          <button className={tab === 'rejected' ? 'active' : ''} onClick={() => setTab('rejected')}>
            Rejected ({rejected})
          </button>
        </div>

        {filtered.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Booking ID</th>
                  <th>Package</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>

              <tbody>
                {filtered.map(b => (
                  <tr key={b.id}>
                    <td>
                      <b>{b.name}</b>
                      <small>{b.phone}</small>
                    </td>
                    <td className="mono">{b.id}</td>
                    <td>{b.packageName}</td>
                    <td>₹{formatINR(b.amount)}</td>
                    <td>
                      <span className={`status-pill ${
                        b.status === 'Approved'
                          ? 'approved'
                          : b.status === 'Rejected'
                            ? 'rejected'
                            : 'pending'
                      }`}>
                        {b.status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="table-action"
                        onClick={() => {
                          setError('')
                          setSelected(b)
                        }}
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">
            <Ticket size={28} />
            <b>No bookings found</b>
            <span>New customer bookings will appear here.</span>
          </div>
        )}
      </section>

      {selected && (
        <div
          className="modal-backdrop"
          onClick={() => !saving && setSelected(null)}
        >
          <div className="review-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-top">
              <div>
                <span className="step-label">BOOKING REVIEW</span>
                <h2>{selected.id}</h2>
              </div>

              <button
                className="icon-button"
                disabled={saving}
                onClick={() => setSelected(null)}
              >
                <X />
              </button>
            </div>

            <div className="review-details">
              <div><small>Customer</small><b>{selected.name}</b></div>
              <div><small>Mobile</small><b>{selected.phone}</b></div>
              <div><small>Email</small><b>{selected.email || 'Not provided'}</b></div>
              <div><small>Package</small><b>{selected.packageName}</b></div>
              <div><small>Amount</small><b>₹{formatINR(selected.amount)}</b></div>
              <div><small>UTR</small><b>{selected.utr || 'Not provided'}</b></div>
              <div><small>Screenshot filename</small><b>{selected.proofName || 'Not provided'}</b></div>
            </div>

            <div className="payment-proof">
              <h3>Payment screenshot</h3>

              {proofLoading && <p>Loading screenshot...</p>}

              {!proofLoading && proofUrl && (
                <a href={proofUrl} target="_blank" rel="noreferrer">
                  <img
                    src={proofUrl}
                    alt="Customer payment screenshot"
                    style={{
                      display: 'block',
                      width: '100%',
                      maxHeight: '420px',
                      objectFit: 'contain',
                      borderRadius: '12px',
                      marginTop: '12px'
                    }}
                  />
                  <small>Tap image to open full size</small>
                </a>
              )}

              {!proofLoading && !proofUrl && (
                <p className="form-error">
                  {proofError || 'No payment screenshot is available for this booking.'}
                </p>
              )}
            </div>

            {error && <p className="form-error">{error}</p>}

            <div className="modal-actions">
              <button
                className="button button-danger"
                disabled={saving}
                onClick={() => updateStatus(selected.id, 'Rejected')}
              >
                {saving ? 'Saving...' : 'Reject booking'}
              </button>

              <button
                className="button button-primary"
                disabled={saving}
                onClick={() => updateStatus(selected.id, 'Approved')}
              >
                {saving ? 'Saving...' : 'Approve booking'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

