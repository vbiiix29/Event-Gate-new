
import { useState } from 'react'
import { Search, Clock3 } from 'lucide-react'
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
      const { data, error: dbError } = await supabase.rpc(
        'lookup_booking_status',
        {
          p_reference: reference.trim(),
          p_phone: phone.trim()
        }
      )

      if (dbError) throw dbError

      setResult(data?.[0] || null)
      setSearched(true)

    } catch (err) {
      setError(err.message || 'Unable to find booking. Please try again.')
    } finally {
      setLoading(false)
    }
  }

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
              placeholder="EG-XXXXXXXX"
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

        {error && (
          <p className="form-error">{error}</p>
        )}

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
                  <small>Package</small>
                  <b>{result.package_name}</b>
                </div>

                <div>
                  <small>Amount</small>
                  <b>₹{formatINR(result.amount)}</b>
                </div>

                <div>
                  <small>Submitted</small>
                  <b>
                    {new Date(result.created_at).toLocaleString('en-IN')}
                  </b>
                </div>
              </div>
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
