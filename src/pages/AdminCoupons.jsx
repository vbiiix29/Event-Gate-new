
import { useEffect, useState } from 'react'
import {
  Tag, Plus, Edit, Pause, Play, RefreshCw,
  Save, X, Users, Ticket, Lock, Globe
} from 'lucide-react'
import { supabase } from '../supabase'
import { packages as fallbackPackages, formatINR } from '../data/event'

const emptyForm = {
  code: '',
  discount_percent: 10,
  package_ids: [],
  min_booking_amount: 0,
  max_redemptions: '',
  per_customer_limit: '',
  starts_at: '',
  expires_at: '',
  is_active: true,
  is_private: false
}

const dateValue = value => {
  if (!value) return ''
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

const dateSave = value => value ? new Date(value).toISOString() : null

export default function AdminCoupons() {
  const [coupons, setCoupons] = useState([])
  const [redemptions, setRedemptions] = useState([])
  const [packages, setPackages] = useState(fallbackPackages)
  const [form, setForm] = useState(emptyForm)
  const [editing, setEditing] = useState(null)
  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [filter, setFilter] = useState('all')

  const loadData = async () => {
    setLoading(true)
    setError('')

    try {
      const [couponResult, redemptionResult, settingsResult] =
        await Promise.all([
          supabase.from('event_coupons').select('*').order('created_at', {
            ascending: false
          }),
          supabase.from('event_coupon_redemptions').select('*').order(
            'created_at',
            { ascending: false }
          ),
          supabase.from('event_site_settings')
            .select('published_config')
            .eq('id', 1)
            .maybeSingle()
        ])

      if (couponResult.error) throw couponResult.error
      if (redemptionResult.error) throw redemptionResult.error

      setCoupons(couponResult.data || [])
      setRedemptions(redemptionResult.data || [])

      const livePackages = settingsResult.data?.published_config?.packages
      if (Array.isArray(livePackages)) {
        setPackages(livePackages.filter(item => item.enabled !== false))
      }
    } catch (err) {
      setError(err.message || 'Unable to load coupons.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const update = (key, value) => {
    setForm(old => ({ ...old, [key]: value }))
  }

  const startNew = () => {
    setEditing(null)
    setForm(emptyForm)
    setError('')
    setMessage('')
    setShowForm(true)
  }

  const startEdit = coupon => {
    setEditing(coupon.id)
    setForm({
      code: coupon.code || '',
      discount_percent: coupon.discount_percent,
      package_ids: coupon.package_ids || [],
      min_booking_amount: coupon.min_booking_amount || 0,
      max_redemptions: coupon.max_redemptions ?? '',
      per_customer_limit: coupon.per_customer_limit ?? '',
      starts_at: dateValue(coupon.starts_at),
      expires_at: dateValue(coupon.expires_at),
      is_active: coupon.is_active,
      is_private: coupon.is_private === true
    })
    setError('')
    setMessage('')
    setShowForm(true)
  }

  const saveCoupon = async e => {
    e.preventDefault()
    setError('')
    setMessage('')

    const code = form.code.trim().toUpperCase()

    if (!/^[A-Z0-9_-]{3,50}$/.test(code)) {
      setError('Use 3–50 characters: letters, numbers, hyphens or underscores.')
      return
    }

    const discount = Number(form.discount_percent)

    if (!Number.isFinite(discount) || discount <= 0 || discount > 100) {
      setError('Discount must be greater than 0 and no more than 100%.')
      return
    }

    if (
      form.starts_at &&
      form.expires_at &&
      new Date(form.expires_at) <= new Date(form.starts_at)
    ) {
      setError('Expiry must be later than the start date.')
      return
    }

    const payload = {
      code,
      discount_percent: discount,
      package_ids: form.package_ids,
      min_booking_amount: Math.max(0, Number(form.min_booking_amount) || 0),
      max_redemptions: form.max_redemptions === ''
        ? null
        : Number(form.max_redemptions),
      per_customer_limit: form.per_customer_limit === ''
        ? null
        : Number(form.per_customer_limit),
      starts_at: dateSave(form.starts_at),
      expires_at: dateSave(form.expires_at),
      is_active: form.is_active,
      is_private: form.is_private
    }

    if (
      (payload.max_redemptions !== null && payload.max_redemptions < 1) ||
      (payload.per_customer_limit !== null && payload.per_customer_limit < 1)
    ) {
      setError('Usage limits must be at least 1.')
      return
    }

    setSaving(true)

    try {
      const result = editing
        ? await supabase.from('event_coupons')
            .update(payload).eq('id', editing)
        : await supabase.from('event_coupons').insert(payload)

      if (result.error) throw result.error

      setMessage(
        editing
          ? 'Coupon updated successfully.'
          : `${payload.is_private ? 'Private' : 'Public'} coupon created successfully.`
      )

      setShowForm(false)
      setForm(emptyForm)
      setEditing(null)
      await loadData()
    } catch (err) {
      setError(err.message || 'Unable to save coupon.')
    } finally {
      setSaving(false)
    }
  }

  const toggleCoupon = async coupon => {
    setError('')
    setMessage('')

    const { error: updateError } = await supabase
      .from('event_coupons')
      .update({ is_active: !coupon.is_active })
      .eq('id', coupon.id)

    if (updateError) {
      setError(updateError.message)
      return
    }

    setMessage(
      coupon.is_active
        ? `${coupon.code} paused.`
        : `${coupon.code} activated.`
    )

    await loadData()
  }

  const usageFor = coupon =>
    redemptions.filter(item => item.coupon_id === coupon.id).length

  const packageNames = ids => {
    if (!ids?.length) return 'All packages'
    return ids.map(id =>
      packages.find(item => item.id === id)?.name || id
    ).join(', ')
  }

  const isExpired = coupon =>
    coupon.expires_at && new Date(coupon.expires_at) < new Date()

  const isNotStarted = coupon =>
    coupon.starts_at && new Date(coupon.starts_at) > new Date()

  const visibleCoupons = coupons.filter(coupon => {
    if (filter === 'public') return coupon.is_private !== true
    if (filter === 'private') return coupon.is_private === true
    return true
  })

  return (
    <section className="admin-table-card">
      <div className="table-heading">
        <div>
          <h2><Tag size={20} /> Coupon Management</h2>
          <p>Create public and private discount codes.</p>
        </div>

        <button
          className="button button-primary"
          onClick={startNew}
        >
          <Plus size={17} /> Create Coupon
        </button>
      </div>

      {error && <p className="form-error">{error}</p>}
      {message && <p>{message}</p>}

      <div style={{
        display: 'flex',
        gap: 10,
        flexWrap: 'wrap',
        margin: '18px 0'
      }}>
        <button
          className="button button-quiet"
          onClick={loadData}
          disabled={loading}
        >
          <RefreshCw size={16} /> Refresh
        </button>

        <button
          className="button button-quiet"
          onClick={() => setShowHistory(v => !v)}
        >
          <Ticket size={16} />
          {showHistory ? 'Hide redemption history' : 'View redemption history'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={saveCoupon}
          style={{
            border: '1px solid #39465a',
            borderRadius: 12,
            padding: 18,
            marginBottom: 24
          }}
        >
          <div className="table-heading">
            <h2>{editing ? 'Edit Coupon' : 'New Coupon'}</h2>
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowForm(false)}
            >
              <X />
            </button>
          </div>

          <div style={{ marginBottom: 20 }}>
            <b>Coupon visibility</b>
            <p style={{ marginTop: 5, fontSize: 13 }}>
              Choose whether customers can see this coupon in public suggestions.
            </p>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: 10,
              marginTop: 12
            }}>
              <button
                type="button"
                onClick={() => update('is_private', false)}
                style={{
                  padding: 15,
                  borderRadius: 11,
                  border: form.is_private
                    ? '1px solid #475569'
                    : '2px solid #2563eb',
                  background: form.is_private ? '#172033' : '#1e3a8a',
                  color: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer'
                }}
              >
                <Globe size={21} />
                <div style={{ fontWeight: 800, marginTop: 8 }}>Public</div>
                <small>Visible to customers</small>
              </button>

              <button
                type="button"
                onClick={() => update('is_private', true)}
                style={{
                  padding: 15,
                  borderRadius: 11,
                  border: form.is_private
                    ? '2px solid #d97706'
                    : '1px solid #475569',
                  background: form.is_private ? '#78350f' : '#172033',
                  color: '#fff',
                  textAlign: 'left',
                  cursor: 'pointer'
                }}
              >
                <Lock size={21} />
                <div style={{ fontWeight: 800, marginTop: 8 }}>Private</div>
                <small>Hidden from public suggestions</small>
              </button>
            </div>

            {form.is_private && (
              <p style={{
                color: '#fbbf24',
                fontSize: 13,
                marginTop: 12
              }}>
                <Lock size={14} style={{ verticalAlign: 'middle' }} /> This code
                will not appear in the public coupon suggestions. Customers
                must know and enter the code manually.
              </p>
            )}
          </div>

          <div className="form-grid">
            <label className="field">
              Coupon code
              <input
                required
                value={form.code}
                maxLength={50}
                placeholder="WELCOME10"
                onChange={e => update(
                  'code',
                  e.target.value.toUpperCase()
                )}
              />
            </label>

            <label className="field">
              Discount percentage
              <input
                required
                type="number"
                min="0.01"
                max="100"
                step="0.01"
                value={form.discount_percent}
                onChange={e => update(
                  'discount_percent',
                  e.target.value
                )}
              />
            </label>

            <label className="field">
              Minimum booking amount (₹)
              <input
                type="number"
                min="0"
                value={form.min_booking_amount}
                onChange={e => update(
                  'min_booking_amount',
                  e.target.value
                )}
              />
            </label>

            <label className="field">
              Total usage limit
              <input
                type="number"
                min="1"
                placeholder="Unlimited"
                value={form.max_redemptions}
                onChange={e => update(
                  'max_redemptions',
                  e.target.value
                )}
              />
            </label>

            <label className="field">
              Per customer limit
              <input
                type="number"
                min="1"
                placeholder="Unlimited"
                value={form.per_customer_limit}
                onChange={e => update(
                  'per_customer_limit',
                  e.target.value
                )}
              />
            </label>

            <label className="field">
              Starts at
              <input
                type="datetime-local"
                value={form.starts_at}
                onChange={e => update('starts_at', e.target.value)}
              />
            </label>

            <label className="field">
              Expires at
              <input
                type="datetime-local"
                value={form.expires_at}
                onChange={e => update('expires_at', e.target.value)}
              />
            </label>
          </div>

          <div style={{ margin: '18px 0' }}>
            <b>Eligible packages</b>
            <p style={{ marginTop: 5 }}>
              Leave all unchecked to allow every package.
            </p>

            <div style={{
              display: 'grid',
              gap: 10,
              marginTop: 12
            }}>
              {packages.map(item => (
                <label key={item.id}>
                  <input
                    type="checkbox"
                    checked={form.package_ids.includes(item.id)}
                    onChange={e => {
                      update(
                        'package_ids',
                        e.target.checked
                          ? [...form.package_ids, item.id]
                          : form.package_ids.filter(id => id !== item.id)
                      )
                    }}
                  />{' '}
                  {item.name}
                </label>
              ))}
            </div>
          </div>

          <label style={{
            display: 'flex',
            alignItems: 'center',
            gap: 9,
            marginBottom: 18
          }}>
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={e => update('is_active', e.target.checked)}
            />
            Coupon active
          </label>

          <div style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap'
          }}>
            <button
              className="button button-primary"
              type="submit"
              disabled={saving}
            >
              <Save size={16} />
              {saving ? 'Saving...' : 'Save Coupon'}
            </button>

            <button
              className="button button-quiet"
              type="button"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div style={{
        display: 'flex',
        gap: 8,
        flexWrap: 'wrap',
        marginBottom: 16
      }}>
        {[
          { value: 'all', label: `All (${coupons.length})` },
          {
            value: 'public',
            label: `Public (${coupons.filter(c => !c.is_private).length})`
          },
          {
            value: 'private',
            label: `Private (${coupons.filter(c => c.is_private).length})`
          }
        ].map(item => (
          <button
            key={item.value}
            type="button"
            className="button button-quiet"
            onClick={() => setFilter(item.value)}
            style={{
              border: filter === item.value
                ? '1px solid #3b82f6'
                : '1px solid transparent',
              background: filter === item.value ? '#1e3a8a' : undefined
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p>Loading coupons...</p>
      ) : visibleCoupons.length === 0 ? (
        <div className="empty-state">
          <Tag size={28} />
          <b>No coupons found</b>
          <span>Create a coupon or change the filter.</span>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Coupon</th>
                <th>Visibility</th>
                <th>Discount</th>
                <th>Packages</th>
                <th>Usage</th>
                <th>Validity</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>

            <tbody>
              {visibleCoupons.map(coupon => {
                const used = usageFor(coupon)
                const expired = isExpired(coupon)
                const upcoming = isNotStarted(coupon)
                const full = coupon.max_redemptions !== null &&
                  coupon.max_redemptions !== undefined &&
                  used >= coupon.max_redemptions

                return (
                  <tr key={coupon.id}>
                    <td>
                      <b>{coupon.code}</b>
                      <small>
                        Minimum ₹{formatINR(coupon.min_booking_amount || 0)}
                      </small>
                    </td>

                    <td>
                      {coupon.is_private ? (
                        <span className="status-pill pending">
                          <Lock size={12} /> Private
                        </span>
                      ) : (
                        <span className="status-pill approved">
                          <Globe size={12} /> Public
                        </span>
                      )}
                    </td>

                    <td><b>{coupon.discount_percent}%</b></td>

                    <td>{packageNames(coupon.package_ids)}</td>

                    <td>
                      {used}
                      {coupon.max_redemptions
                        ? ` / ${coupon.max_redemptions}`
                        : ' / ∞'}
                    </td>

                    <td>
                      <small>
                        {coupon.starts_at
                          ? new Date(coupon.starts_at).toLocaleDateString()
                          : 'Immediately'}
                        {' – '}
                        {coupon.expires_at
                          ? new Date(coupon.expires_at).toLocaleDateString()
                          : 'No expiry'}
                      </small>
                    </td>

                    <td>
                      <span className={`status-pill ${
                        !coupon.is_active || expired || full
                          ? 'rejected'
                          : upcoming
                            ? 'pending'
                            : 'approved'
                      }`}>
                        {!coupon.is_active
                          ? 'Paused'
                          : expired
                            ? 'Expired'
                            : full
                              ? 'Limit reached'
                              : upcoming
                                ? 'Scheduled'
                                : 'Active'}
                      </span>
                    </td>

                    <td>
                      <div style={{
                        display: 'flex',
                        gap: 8,
                        flexWrap: 'wrap'
                      }}>
                        <button
                          className="table-action"
                          onClick={() => startEdit(coupon)}
                        >
                          <Edit size={14} /> Edit
                        </button>

                        <button
                          className="table-action"
                          onClick={() => toggleCoupon(coupon)}
                        >
                          {coupon.is_active
                            ? <><Pause size={14} /> Pause</>
                            : <><Play size={14} /> Activate</>}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {showHistory && (
        <section style={{ marginTop: 28 }}>
          <h2><Users size={20} /> Redemption History</h2>
          <p>Recorded coupon uses from submitted bookings.</p>

          {redemptions.length === 0 ? (
            <p>No coupon redemptions recorded yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Coupon</th>
                    <th>Type</th>
                    <th>Booking reference</th>
                    <th>Customer phone</th>
                    <th>Package</th>
                    <th>Original</th>
                    <th>Discount</th>
                    <th>Paid</th>
                    <th>Date</th>
                  </tr>
                </thead>

                <tbody>
                  {redemptions.map(item => {
                    const coupon = coupons.find(
                      c => c.id === item.coupon_id
                    )

                    return (
                      <tr key={item.id}>
                        <td><b>{coupon?.code || item.coupon_id}</b></td>
                        <td>
                          {coupon?.is_private ? 'Private' : 'Public'}
                        </td>
                        <td className="mono">{item.booking_reference}</td>
                        <td>{item.customer_phone}</td>
                        <td>{item.package_id}</td>
                        <td>₹{formatINR(item.original_amount)}</td>
                        <td>₹{formatINR(item.discount_amount)}</td>
                        <td>₹{formatINR(item.final_amount)}</td>
                        <td>
                          {new Date(item.created_at).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </section>
  )
}
