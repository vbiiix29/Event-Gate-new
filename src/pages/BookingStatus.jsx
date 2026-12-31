
import { useState } from 'react'
import { Search, Clock3, Users, Ticket, Tag } from 'lucide-react'
import { formatINR } from '../data/event'
import { supabase } from '../supabase'

export default function BookingStatus() {
  const [reference, setReference] = useState('')
  const [phone, setPhone] = useState('')
  const [result, setResult] = useState(null)
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const search = async e => {
    e.preventDefault()
    setLoading(true)
    setError('')
    setResult(null)
    setSearched(false)

    try {
      if (!/^[6-9]\d{9}$/.test(phone.trim())) {
        throw new Error('Enter a valid 10-digit registered mobile number.')
      }

      const { data, error: dbError } = await supabase.rpc(
        'lookup_booking_status_multi',
        {
          p_reference: reference.trim().toUpperCase(),
          p_phone: phone.trim()
        }
      )

      if (dbError) throw dbError

      setResult(data || null)
      setSearched(true)
    } catch (err) {
      setError(err.message || 'Unable to find booking. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const items = Array.isArray(result?.items) ? result.items : []

  return (
    <main className="inner-page">
      <div className="inner-heading">
        <span className="eyebrow">CUSTOMER PORTAL</span>
        <h1>Track your <em>booking.</em></h1>
        <p>Enter your booking reference and registered mobile number.</p>
      </div>

      <section className="form-panel status-panel">
        <form onSubmit={search} className="form-grid">
          <label className="field full">
            Booking reference
            <input
              value={reference}
              onChange={e => setReference(e.target.value.toUpperCase())}
              placeholder="EG-XXXXXXXXXXXX"
              required
            />
          </label>

          <label className="field full">
            Registered mobile number
            <input
              value={phone}
              onChange={e =>
                setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))
              }
              inputMode="numeric"
              placeholder="10-digit mobile number"
              required
            />
          </label>

          <button
            className="button button-primary full"
            type="submit"
            disabled={loading}
          >
            <Search size={17} />
            {loading ? 'Searching...' : 'Find booking'}
          </button>
        </form>

        {error && <p className="form-error">{error}</p>}

        {searched && (
          result ? (
            <div className="status-result">
              <div className="result-top">
                <div>
                  <span className="muted-label">BOOKING FOUND</span>
                  <h3>{result.booking_reference}</h3>
                </div>

                <span
                  className={`status-pill ${
                    result.status === 'Approved'
                      ? 'approved'
                      : result.status === 'Rejected'
                        ? 'rejected'
                        : 'pending'
                  }`}
                >
                  {result.status}
                </span>
              </div>

              <div className="result-grid">
                <div>
                  <small>Customer</small>
                  <b>{result.customer_name || 'Customer'}</b>
                </div>

                <div>
                  <small>Total people</small>
                  <b>
                    <Users size={15} style={{ verticalAlign: 'middle' }} />
                    {' '}{result.total_people ?? '—'}
                  </b>
                </div>

                <div>
                  <small>Final amount</small>
                  <b>₹{formatINR(result.amount)}</b>
                </div>

                <div>
                  <small>Submitted</small>
                  <b>
                    {new Date(result.created_at).toLocaleString('en-IN')}
                  </b>
                </div>
              </div>

              <div style={{
                borderTop: '1px solid #39465a',
                marginTop: 18,
                paddingTop: 16
              }}>
                <h3 style={{ marginTop: 0 }}>
                  <Ticket size={18} style={{ verticalAlign: 'middle' }} />
                  {' '}Package breakdown
                </h3>

                {items.length > 0 ? (
                  <div style={{ display: 'grid', gap: 10 }}>
                    {items.map((item, index) => (
                      <div
                        key={`${item.package_id || item.package_name}-${index}`}
                        style={{
                          border: '1px solid #39465a',
                          borderRadius: 10,
                          padding: 13
                        }}
                      >
                        <b>{item.package_name}</b>

                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                          marginTop: 8,
                          fontSize: 14
                        }}>
                          <span>Quantity</span>
                          <strong>{item.quantity}</strong>
                        </div>

                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 10,
                          fontSize: 14
                        }}>
                          <span>People</span>
                          <strong>{item.people_count}</strong>
                        </div>

                        {item.line_total != null && (
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            gap: 10,
                            fontSize: 14
                          }}>
                            <span>Package total</span>
                            <strong>₹{formatINR(item.line_total)}</strong>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>{result.package_name}</p>
                )}
              </div>

              <div style={{
                borderTop: '1px solid #39465a',
                marginTop: 18,
                paddingTop: 14
              }}>
                <div className="selected-summary">
                  <span>Original amount</span>
                  <b>₹{formatINR(result.original_amount ?? result.amount)}</b>
                </div>

                {Number(result.discount_amount) > 0 && (
                  <div className="selected-summary">
                    <span>
                      <Tag size={15} style={{ verticalAlign: 'middle' }} />
                      {' '}Discount {result.coupon_code ? `(${result.coupon_code})` : ''}
                    </span>
                    <b style={{ color: '#4ade80' }}>
                      −₹{formatINR(result.discount_amount)}
                    </b>
                  </div>
                )}

                <div className="selected-summary">
                  <strong>Final payable amount</strong>
                  <strong>₹{formatINR(result.amount)}</strong>
                </div>
              </div>

              {result.ticket_id && result.status === 'Approved' && (
                <div className="reference-box" style={{ marginTop: 18 }}>
                  <span>ASSIGNED TICKET ID</span>
                  <strong>{result.ticket_id}</strong>
                  <small>Your physical QR ticket is linked to this booking.</small>
                </div>
              )}

              <p style={{
                color: '#94a3b8',
                fontSize: 13,
                marginBottom: 0
              }}>
                One booking reference represents the complete package
                purchase and one assigned entry QR.
              </p>
            </div>
          ) : (
            <p className="form-error">
              No matching booking found. Check your reference and mobile number.
            </p>
          )
        )}

        <div className="status-footnote">
          <Clock3 size={16} />
          Booking status is retrieved from the database.
        </div>
      </section>
    </main>
  )
}
