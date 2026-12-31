
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight, CalendarDays, CheckCircle2, Clock3, MapPin,
  ShieldCheck, Ticket, Users, Tag, X, RefreshCw
} from 'lucide-react'

import {
  eventConfig as fallbackEvent,
  packages as fallbackPackages,
  formatINR
} from '../data/event'

import PackageCard from '../components/PackageCard'
import { supabase } from '../supabase'

const blankCustomer = { name: '', phone: '', email: '' }
const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
const maxFileSize = 2 * 1024 * 1024

const groupPrice = (price, size) =>
  Math.ceil((Number(price) / 10 * size) / 100) * 100 - 1

export default function Home({ bookings, setBookings, setPage }) {
  const [liveConfig, setLiveConfig] = useState({
    ...fallbackEvent,
    packages: fallbackPackages,
    bookingEnabled: true,
    showCouponCode: true
  })

  const [quantities, setQuantities] = useState({ single: 1 })
  const [groupSize, setGroupSize] = useState(3)
  const [customer, setCustomer] = useState(blankCustomer)
  const [step, setStep] = useState('packages')
  const [utr, setUtr] = useState('')
  const [proofFile, setProofFile] = useState(null)
  const [proofName, setProofName] = useState('')
  const [preview, setPreview] = useState('')
  const [latest, setLatest] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const [couponInput, setCouponInput] = useState('')
  const [coupon, setCoupon] = useState(null)
  const [couponLoading, setCouponLoading] = useState(false)
  const [availableCoupons, setAvailableCoupons] = useState([])
  const [loadingCoupons, setLoadingCoupons] = useState(false)
  const [couponListError, setCouponListError] = useState('')

  useEffect(() => {
    let active = true

    const loadPublishedSettings = async () => {
      const { data, error: settingsError } = await supabase.rpc(
        'get_public_event_settings'
      )

      if (settingsError) {
        console.error('Unable to load published settings:', settingsError)
        return
      }

      if (active && data) {
        setLiveConfig({
          ...fallbackEvent,
          showCouponCode: true,
          bookingEnabled: true,
          ...data,
          packages: Array.isArray(data.packages)
            ? data.packages
            : fallbackPackages
        })
      }
    }

    loadPublishedSettings()
    return () => { active = false }
  }, [])

  const packages = useMemo(
    () => (liveConfig.packages || []).filter(item => item.enabled !== false),
    [liveConfig.packages]
  )

  const selectedItems = useMemo(
    () => packages.filter(item => Number(quantities[item.id]) > 0),
    [packages, quantities]
  )

  const isExclusive = selectedItems.some(
    item => item.id === 'family' || item.id === 'group'
  )

  const orderItems = useMemo(() => {
    return selectedItems.map(item => {
      const quantity = Number(quantities[item.id]) || 0
      const unitPrice = Number(item.price) || 0
      const lineTotal = item.id === 'group'
        ? groupPrice(unitPrice, groupSize)
        : unitPrice * quantity

      const peopleCount = item.id === 'group'
        ? groupSize
        : item.id === 'family'
          ? 4
          : (item.id === 'couple' ? 2 : 1) * quantity

      return {
        package_id: item.id,
        package_name: item.name,
        quantity,
        group_size: item.id === 'group' ? groupSize : null,
        people_count: peopleCount,
        unit_price: item.id === 'group' ? lineTotal : unitPrice,
        line_total: lineTotal
      }
    })
  }, [selectedItems, quantities, groupSize])

  const originalAmount = orderItems.reduce(
    (sum, item) => sum + item.line_total,
    0
  )

  const totalPeople = orderItems.reduce(
    (sum, item) => sum + item.people_count,
    0
  )

  const displayedPrice = coupon
    ? Number(coupon.final_amount)
    : originalAmount

  const displayedDiscount = coupon
    ? Number(coupon.discount_amount)
    : 0

  const currency = liveConfig.currency || '₹'

  const clearCoupon = () => {
    setCoupon(null)
    setCouponInput('')
  }

  const selectPackage = item => {
    setError('')
    clearCoupon()

    if (item.id === 'family' || item.id === 'group') {
      setQuantities({ [item.id]: 1 })
      return
    }

    setQuantities(old => {
      const next = { ...old }
      delete next.family
      delete next.group

      if (!next[item.id]) next[item.id] = 1
      return next
    })
  }

  const changeQuantity = (id, amount) => {
    setError('')
    clearCoupon()

    setQuantities(old => {
      const current = Number(old[id]) || 0
      const nextValue = Math.max(0, Math.min(100, current + amount))
      const next = { ...old }

      if (nextValue === 0) {
        delete next[id]
      } else {
        next[id] = nextValue
      }

      return next
    })
  }

  const update = e =>
    setCustomer(old => ({
      ...old,
      [e.target.name]:
        e.target.name === 'name'
          ? e.target.value.toUpperCase()
          : e.target.value
    }))

  const applyCoupon = async codeToApply => {
    setError('')

    const code = (codeToApply || couponInput).trim().toUpperCase()

    if (!code) {
      setError('Select a coupon or enter a coupon code.')
      return
    }

    if (!/^[6-9]\d{9}$/.test(customer.phone)) {
      setError('Enter your valid mobile number before applying a coupon.')
      return
    }

    if (!orderItems.length) {
      setError('Select at least one package.')
      return
    }

    setCouponLoading(true)

    try {
      const { data, error: couponError } = await supabase.rpc(
        'validate_event_coupon_multi',
        {
          p_code: code,
          p_items: orderItems.map(item => ({
            package_id: item.package_id,
            quantity: item.quantity,
            group_size: item.group_size
          })),
          p_phone: customer.phone
        }
      )

      if (couponError) throw couponError

      if (!data?.valid) {
        throw new Error(data?.message || 'This coupon is not valid for your booking.')
      }

      setCoupon(data)
      setCouponInput(data.code || code)
      setError('')
    } catch (err) {
      setCoupon(null)
      setError(err.message || 'Unable to validate coupon.')
    } finally {
      setCouponLoading(false)
    }
  }

  const startDetails = () => {
    if (!liveConfig.bookingEnabled) {
      setError('Bookings are currently closed.')
      return
    }

    if (!orderItems.length) {
      setError('Select at least one package.')
      return
    }

    if (
      orderItems.some(item =>
        item.package_id === 'family' || item.package_id === 'group'
      ) && orderItems.length > 1
    ) {
      setError('Family and Group packages must be booked separately.')
      return
    }

    setError('')
    clearCoupon()
    setStep('details')

    document.getElementById('booking')?.scrollIntoView({
      behavior: 'smooth'
    })
  }

  const submitDetails = e => {
    e.preventDefault()

    if (!/^[6-9]\d{9}$/.test(customer.phone)) {
      return setError('Enter a valid 10-digit Indian mobile number.')
    }

    if (
      customer.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)
    ) {
      return setError('Enter a valid email address or leave it blank.')
    }

    setError('')
    setStep('payment')
  }

  const selectProof = e => {
    const file = e.target.files?.[0]

    setError('')
    setProofFile(null)
    setProofName('')
    setPreview('')

    if (!file) return

    if (!allowedTypes.includes(file.type)) {
      setError('Only JPEG, PNG and WebP images are allowed.')
      e.target.value = ''
      return
    }

    if (file.size > maxFileSize) {
      setError('Payment screenshot must be 2 MB or smaller.')
      e.target.value = ''
      return
    }

    setProofFile(file)
    setProofName(file.name)
    setPreview(URL.createObjectURL(file))
  }

  const submitDemo = async e => {
    e.preventDefault()
    setError('')

    if (submitting) return

    if (!liveConfig.bookingEnabled) {
      setError('Bookings are currently closed.')
      return
    }

    if (!orderItems.length) {
      setError('Select at least one package.')
      return
    }

    if (!utr.trim() && !proofFile) {
      setError('Enter a UTR number or select a payment screenshot.')
      return
    }

    setSubmitting(true)
    let uploadedPath = null

    try {
      const reference = `EG-${crypto.randomUUID()
        .replace(/-/g, '')
        .slice(0, 12)
        .toUpperCase()}`

      if (proofFile) {
        const extension = proofFile.type === 'image/jpeg'
          ? 'jpg'
          : proofFile.type === 'image/png'
            ? 'png'
            : 'webp'

        uploadedPath = `${reference}/${crypto.randomUUID()}.${extension}`

        const { error: uploadError } = await supabase.storage
          .from('payment-proofs')
          .upload(uploadedPath, proofFile, {
            contentType: proofFile.type,
            upsert: false
          })

        if (uploadError) throw uploadError
      }

      const { data, error: bookingError } = await supabase.rpc(
        'submit_event_booking_multi',
        {
          p_booking_reference: reference,
          p_customer_name: customer.name.trim().toUpperCase(),
          p_phone: customer.phone,
          p_email: customer.email.trim() || null,
          p_items: orderItems.map(item => ({
            package_id: item.package_id,
            quantity: item.quantity,
            group_size: item.group_size
          })),
          p_coupon_code: liveConfig.showCouponCode !== false
            ? coupon?.code || null
            : null,
          p_utr: utr.trim() || null,
          p_proof_file_name: proofName || null,
          p_proof_file_path: uploadedPath
        }
      )

      if (bookingError) throw bookingError

      if (!data?.success) {
        throw new Error(data?.message || 'Booking could not be submitted.')
      }

      const booking = {
        id: reference,
        name: customer.name.trim().toUpperCase(),
        phone: customer.phone,
        email: customer.email.trim(),
        packageName: orderItems.map(item =>
          `${item.package_name} × ${item.quantity}`
        ).join(' + '),
        packageId: orderItems.length === 1
          ? orderItems[0].package_id
          : 'multiple',
        items: orderItems,
        totalPeople,
        amount: Number(data.final_amount),
        originalAmount: Number(data.original_amount),
        discountAmount: Number(data.discount_amount),
        couponCode: data.coupon_code || null,
        utr: utr.trim(),
        proofName,
        status: 'Pending verification',
        createdAt: new Date().toLocaleString('en-IN')
      }

      setBookings(old => [booking, ...old])
      setLatest(booking)
      setStep('success')
    } catch (err) {
      console.error('Booking error:', err)

      if (uploadedPath) {
        await supabase.storage
          .from('payment-proofs')
          .remove([uploadedPath])
      }

      setError(err.message || 'Unable to save booking.')
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setStep('packages')
    setCustomer(blankCustomer)
    setUtr('')
    setProofFile(null)
    setProofName('')
    setPreview('')
    setLatest(null)
    setError('')
    setQuantities({ single: 1 })
    setGroupSize(3)
    clearCoupon()
    setAvailableCoupons([])
  }

  // Load offers for the complete selected booking.
  useEffect(() => {
    let active = true

    const loadAvailableCoupons = async () => {
      if (
        step !== 'payment' ||
        !orderItems.length ||
        liveConfig.showCouponCode === false
      ) {
        setAvailableCoupons([])
        return
      }

      setLoadingCoupons(true)
      setCouponListError('')

      try {
        const { data, error: listError } = await supabase.rpc(
          'get_available_event_coupons_multi',
          {
            p_items: orderItems.map(item => ({
              package_id: item.package_id,
              quantity: item.quantity,
              group_size: item.group_size
            })),
            p_phone: customer.phone || null
          }
        )

        if (listError) throw listError

        if (active) {
          setAvailableCoupons(
            Array.isArray(data)
              ? data
              : Array.isArray(data?.coupons)
                ? data.coupons
                : []
          )
        }
      } catch (err) {
        console.error('Unable to load available coupons:', err)

        if (active) {
          setAvailableCoupons([])
          setCouponListError(
            'Unable to load available coupons. You can still enter a code manually.'
          )
        }
      } finally {
        if (active) setLoadingCoupons(false)
      }
    }

    loadAvailableCoupons()

    return () => { active = false }
  }, [step, quantities, groupSize, customer.phone, liveConfig.showCouponCode])

  const eventTitle = liveConfig.eventName || 'Event'
  const titleParts = eventTitle.trim().split(/\s+/)
  const eventAddress = [
    liveConfig.venue,
    liveConfig.address,
    liveConfig.city
  ].filter(Boolean).join(', ')

  return (
    <>
      <section
        className="hero"
        id="home"
        style={{
          ...(liveConfig.bannerUrl ? {
            backgroundImage: `linear-gradient(90deg, rgba(5,8,18,.88), rgba(5,8,18,.45)), url("${liveConfig.bannerUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          } : {}),
          ...(liveConfig.accent ? { '--accent': liveConfig.accent } : {})
        }}
      >
        <div className="hero-glow" />

        <div className="hero-content">
          {liveConfig.logoUrl && (
            <img
              src={liveConfig.logoUrl}
              alt={liveConfig.brandName || 'Event logo'}
              style={{
                maxWidth: 150,
                maxHeight: 75,
                objectFit: 'contain',
                marginBottom: 20
              }}
            />
          )}

          <div className="eyebrow">
            <span className="live-dot" />
            {liveConfig.brandName || 'EVENT GATE'}
          </div>

          <h1>
            {titleParts.slice(0, -1).join(' ')}{' '}
            <em>{titleParts.at(-1)}</em>
          </h1>

          <p className="hero-lede">
            {liveConfig.tagline} {liveConfig.description}
          </p>

          <div className="hero-actions">
            <button
              className="button button-primary"
              onClick={() =>
                document.getElementById('booking')?.scrollIntoView({
                  behavior: 'smooth'
                })
              }
            >
              Explore passes <ArrowRight size={17} />
            </button>

            <button
              className="button button-quiet"
              onClick={() => setPage('status')}
            >
              Find my booking
            </button>
          </div>

          <div className="event-facts">
            {liveConfig.date && <span><CalendarDays />{liveConfig.date}</span>}
            {liveConfig.time && <span><Clock3 />{liveConfig.time}</span>}
            {(liveConfig.city || liveConfig.venue) && (
              <span><MapPin />{liveConfig.city || liveConfig.venue}</span>
            )}
          </div>
        </div>

        <div className="hero-art" aria-hidden="true">
          <div className="orb orb-one" />
          <div className="orb orb-two" />
          <div className="hero-stamp">
            <span>ONE NIGHT</span>
            <b>∞</b>
            <span>MEMORIES</span>
          </div>
          <div className="hero-side-note">CURATED EXPERIENCES</div>
        </div>
      </section>

      <section className="booking-section" id="booking">
        <div className="section-intro">
          <div>
            <div className="eyebrow">YOUR NIGHT, YOUR WAY</div>
            <h2>Choose your <em>passes.</em></h2>
            <p>
              Combine Single and Couple passes, or select one Family
              or Group package.
            </p>
          </div>

          <div className="secure-note">
            <ShieldCheck size={18} />
            Secure booking flow <span>·</span> One booking reference
          </div>
        </div>

        {!liveConfig.bookingEnabled && (
          <p className="form-error">
            Bookings are currently closed. Please check again later.
          </p>
        )}

        {step === 'packages' && (
          <>
            {packages.length > 0 ? (
              <div className="package-grid">
                {packages.map(item => (
                  <PackageCard
                    key={item.id}
                    item={item}
                    selected={Number(quantities[item.id]) > 0}
                    onSelect={() => selectPackage(item)}
                  />
                ))}
              </div>
            ) : (
              <p>No booking packages are currently available.</p>
            )}

            <div className="form-panel" style={{ marginTop: 22 }}>
              <h3 style={{ marginTop: 0 }}>Adjust your quantities</h3>

              <p style={{ color: '#94a3b8' }}>
                Single and Couple can be combined. Family and Group
                must be booked separately.
              </p>

              {packages.map(item => {
                const quantity = Number(quantities[item.id]) || 0
                const exclusive = item.id === 'family' || item.id === 'group'

                return (
                  <div
                    key={item.id}
                    className="selected-summary"
                    style={{ gap: 12, flexWrap: 'wrap' }}
                  >
                    <div style={{ flex: 1, minWidth: 120 }}>
                      <b>{item.name}</b>
                      <small style={{ display: 'block', color: '#94a3b8' }}>
                        {currency}{formatINR(item.price)}
                        {item.id === 'group' ? ' base price for 10 people' : ''}
                      </small>
                    </div>

                    {exclusive ? (
                      <button
                        type="button"
                        className={quantity ? 'button button-primary' : 'button button-outline'}
                        onClick={() => {
                          setError('')
                          clearCoupon()
                          setQuantities(old => {
                            if (old[item.id]) return {}
                            return { [item.id]: 1 }
                          })
                          if (item.id === 'group' && !quantity) setGroupSize(3)
                        }}
                      >
                        {quantity ? 'Selected' : 'Select'}
                      </button>
                    ) : (
                      <div className="stepper">
                        <button
                          type="button"
                          onClick={() => changeQuantity(item.id, -1)}
                          disabled={quantity <= 0}
                          aria-label={`Decrease ${item.name} quantity`}
                        >
                          −
                        </button>

                        <strong>{quantity}</strong>

                        <button
                          type="button"
                          onClick={() => changeQuantity(item.id, 1)}
                          disabled={quantity >= 100 || isExclusive}
                          aria-label={`Increase ${item.name} quantity`}
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}

              {quantities.group > 0 && (
                <div className="group-picker">
                  <div>
                    <b>Group size</b>
                    <small>Choose between 3 and 10 people.</small>
                  </div>

                  <div className="stepper">
                    <button
                      type="button"
                      onClick={() => {
                        setGroupSize(v => Math.max(3, v - 1))
                        clearCoupon()
                      }}
                      disabled={groupSize <= 3}
                    >
                      −
                    </button>

                    <strong>{groupSize} people</strong>

                    <button
                      type="button"
                      onClick={() => {
                        setGroupSize(v => Math.min(10, v + 1))
                        clearCoupon()
                      }}
                      disabled={groupSize >= 10}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>

            {orderItems.length > 0 && (
              <div className="order-strip">
                <div style={{ flex: 1 }}>
                  <span className="muted-label">YOUR BOOKING</span>

                  {orderItems.map(item => (
                    <b key={item.package_id} style={{ display: 'block' }}>
                      {item.package_name} × {item.quantity}
                      {item.package_id === 'group' ? ` · ${groupSize} people` : ''}
                    </b>
                  ))}

                  <small>{totalPeople} total people · One QR ticket</small>
                </div>

                <div className="order-total">
                  <span>Total</span>
                  <strong>{currency}{formatINR(originalAmount)}</strong>
                </div>

                <button
                  className="button button-primary"
                  onClick={startDetails}
                  disabled={!liveConfig.bookingEnabled}
                >
                  Continue <ArrowRight size={17} />
                </button>
              </div>
            )}

            {error && <p className="form-error">{error}</p>}
          </>
        )}

        {step === 'details' && (
          <div className="form-panel">
            <button className="text-back" onClick={() => setStep('packages')}>
              ← Back to passes
            </button>

            <div className="form-heading">
              <span className="step-label">STEP 01 / 02</span>
              <h3>Your details</h3>
              <p>Enter your booking details.</p>
            </div>

            {orderItems.map(item => (
              <div className="selected-summary" key={item.package_id}>
                <span>{item.package_name} × {item.quantity}</span>
                <b>{currency}{formatINR(item.line_total)}</b>
              </div>
            ))}

            <div className="selected-summary">
              <span>Total people</span>
              <b>{totalPeople}</b>
            </div>

            <div className="selected-summary">
              <span>Booking total</span>
              <b>{currency}{formatINR(originalAmount)}</b>
            </div>

            <form onSubmit={submitDetails} className="form-grid">
              <label className="field full">
                Full name
                <input
                  name="name"
                  value={customer.name}
                  onChange={update}
                  placeholder="Enter full name"
                  required
                  minLength="2"
                  autoComplete="name"
                />
              </label>

              <label className="field">
                Mobile number
                <input
                  name="phone"
                  value={customer.phone}
                  onChange={e => {
                    setCustomer(v => ({
                      ...v,
                      phone: e.target.value.replace(/\D/g, '').slice(0, 10)
                    }))
                    clearCoupon()
                  }}
                  placeholder="10-digit mobile number"
                  inputMode="numeric"
                  required
                  autoComplete="tel"
                />
              </label>

              <label className="field">
                Email <span>(optional)</span>
                <input
                  name="email"
                  type="email"
                  value={customer.email}
                  onChange={update}
                  placeholder="name@example.com"
                  autoComplete="email"
                />
              </label>

              {error && <p className="form-error full">{error}</p>}

              <button className="button button-primary full" type="submit">
                Continue to payment details <ArrowRight size={17} />
              </button>
            </form>
          </div>
        )}

        {step === 'payment' && (
          <div className="form-panel">
            <button
              className="text-back"
              onClick={() => setStep('details')}
            >
              ← Back to details
            </button>

            <div className="form-heading">
              <span className="step-label">STEP 02 / 02</span>
              <h3>Payment details</h3>
              <p>Submit your payment details for verification by our team.</p>
            </div>

            <div className="payment-demo">
              <div className="payment-amount">
                <span>PAYMENT AMOUNT</span>
                <strong>{currency}{formatINR(displayedPrice)}</strong>
                <small>{totalPeople} people · {orderItems.length} package types</small>
              </div>

              <div className="qr-placeholder">
                {liveConfig.paymentQrUrl ? (
                  <img
                    src={liveConfig.paymentQrUrl}
                    alt="Event payment QR code"
                    style={{
                      width: '100%',
                      maxWidth: 220,
                      height: 'auto',
                      objectFit: 'contain'
                    }}
                  />
                ) : (
                  <>
                    <Ticket size={34} />
                    <b>PAYMENT QR</b>
                    <small>Payment QR has not been configured yet.</small>
                  </>
                )}

                {liveConfig.upiId && <b>UPI ID: {liveConfig.upiId}</b>}
              </div>
            </div>

            {orderItems.map(item => (
              <div className="selected-summary" key={item.package_id}>
                <span>{item.package_name} × {item.quantity}</span>
                <b>{currency}{formatINR(item.line_total)}</b>
              </div>
            ))}

            <div className="selected-summary">
              <span>Total people</span>
              <b>{totalPeople}</b>
            </div>

            {liveConfig.paymentInstructions && (
              <p className="demo-warning">{liveConfig.paymentInstructions}</p>
            )}

            {eventAddress && (
              <p className="demo-warning">Venue: {eventAddress}</p>
            )}

            {liveConfig.bookingInstructions && (
              <p className="demo-warning">{liveConfig.bookingInstructions}</p>
            )}

            {liveConfig.showCouponCode !== false && (
              <section style={{
                border: '1px solid #39465a',
                borderRadius: 12,
                padding: 16,
                margin: '20px 0',
                background: '#111827'
              }}>
                <h3 style={{
                  marginTop: 0,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}>
                  <Tag size={19} /> Available Offers
                </h3>

                <p style={{ color: '#94a3b8', fontSize: 13 }}>
                  Offers apply to the complete booking when all selected
                  packages are eligible.
                </p>

                {coupon ? (
                  <div style={{
                    border: '1px solid #16a34a',
                    borderRadius: 10,
                    padding: 14,
                    marginTop: 12
                  }}>
                    <p style={{ color: '#4ade80', marginTop: 0 }}>
                      <CheckCircle2 size={17} style={{ verticalAlign: 'middle' }} />
                      {' '}Coupon {coupon.code} applied!
                    </p>

                    <div className="selected-summary">
                      <span>Original price</span>
                      <b>{currency}{formatINR(originalAmount)}</b>
                    </div>

                    <div className="selected-summary">
                      <span>Discount</span>
                      <b style={{ color: '#4ade80' }}>
                        −{currency}{formatINR(displayedDiscount)}
                      </b>
                    </div>

                    <div className="selected-summary">
                      <span>Payable amount</span>
                      <b>{currency}{formatINR(displayedPrice)}</b>
                    </div>

                    <button
                      type="button"
                      className="button button-quiet"
                      onClick={clearCoupon}
                    >
                      <X size={16} /> Remove coupon
                    </button>
                  </div>
                ) : (
                  <>
                    {loadingCoupons ? (
                      <p style={{ color: '#94a3b8' }}>
                        <RefreshCw size={15} /> Loading available offers...
                      </p>
                    ) : availableCoupons.length > 0 ? (
                      <div style={{
                        display: 'grid',
                        gap: 12,
                        marginTop: 14
                      }}>
                        {availableCoupons.map(item => (
                          <div
                            key={item.id || item.code}
                            style={{
                              border: '1px dashed #70e1ff',
                              borderRadius: 10,
                              padding: 14
                            }}
                          >
                            <div style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: 10,
                              flexWrap: 'wrap'
                            }}>
                              <div>
                                <b style={{
                                  fontSize: 17,
                                  letterSpacing: 1
                                }}>
                                  {item.code}
                                </b>

                                <div style={{
                                  color: '#4ade80',
                                  fontSize: 19,
                                  fontWeight: 700,
                                  marginTop: 5
                                }}>
                                  {item.discount_percent}% OFF
                                </div>
                              </div>

                              <button
                                type="button"
                                className="button button-primary"
                                disabled={couponLoading}
                                onClick={() => applyCoupon(item.code)}
                              >
                                {couponLoading ? 'Applying...' : 'Apply Coupon'}
                              </button>
                            </div>

                            {Number(item.min_booking_amount) > 0 && (
                              <small style={{
                                display: 'block',
                                color: '#94a3b8',
                                marginTop: 8
                              }}>
                                Minimum booking: {currency}{formatINR(item.min_booking_amount)}
                              </small>
                            )}

                            {item.expires_at && (
                              <small style={{
                                display: 'block',
                                color: '#94a3b8',
                                marginTop: 4
                              }}>
                                Valid until: {new Date(item.expires_at).toLocaleDateString('en-IN')}
                              </small>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ color: '#94a3b8' }}>
                        No available coupons for this booking at the moment.
                      </p>
                    )}

                    {couponListError && (
                      <p className="form-error">{couponListError}</p>
                    )}

                    <div style={{
                      borderTop: '1px solid #334155',
                      paddingTop: 14,
                      marginTop: 16
                    }}>
                      <label className="field">
                        Have another coupon code?
                        <input
                          value={couponInput}
                          onChange={e => setCouponInput(e.target.value.toUpperCase())}
                          placeholder="Enter coupon code"
                          maxLength={50}
                        />
                      </label>

                      <button
                        type="button"
                        className="button button-outline"
                        disabled={couponLoading || !couponInput.trim()}
                        onClick={() => applyCoupon()}
                      >
                        {couponLoading ? 'Checking...' : 'Apply Code'}
                      </button>
                    </div>
                  </>
                )}
              </section>
            )}

            <form onSubmit={submitDemo} className="form-grid">
              <label className="field full">
                UPI transaction reference / UTR
                <input
                  value={utr}
                  onChange={e =>
                    setUtr(e.target.value.replace(/\s/g, '').slice(0, 30))
                  }
                  placeholder="Enter reference number"
                />
              </label>

              <label className="field full">
                Payment screenshot
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={selectProof}
                />
                <small>JPEG, PNG or WebP · Maximum 2 MB</small>
              </label>

              {preview && (
                <div className="proof-preview full">
                  <img src={preview} alt="Payment screenshot preview" />
                  <span>{proofName}</span>
                </div>
              )}

              <p className="demo-warning full">
                Your screenshot will be stored privately.
                Your payment will still need manual verification.
              </p>

              {error && <p className="form-error full">{error}</p>}

              <button
                className="button button-primary full"
                type="submit"
                disabled={submitting || !liveConfig.bookingEnabled}
              >
                {submitting ? 'Submitting booking...' : 'Submit booking'}
                {!submitting && <ArrowRight size={17} />}
              </button>
            </form>
          </div>
        )}

        {step === 'success' && latest && (
          <div className="form-panel success-panel">
            <div className="success-mark">
              <CheckCircle2 size={32} />
            </div>

            <span className="step-label">BOOKING SUBMITTED</span>
            <h3>Thanks, {latest.name.split(' ')[0]}.</h3>

            <p>
              Your booking details have been submitted.
              Payment is pending verification.
            </p>

            <div className="reference-box">
              <span>BOOKING REFERENCE</span>
              <strong>{latest.id}</strong>

              <button
                className="button button-outline"
                onClick={() => navigator.clipboard?.writeText(latest.id)}
              >
                Copy reference
              </button>
            </div>

            {latest.items.map(item => (
              <div className="selected-summary" key={item.package_id}>
                <span>{item.package_name} × {item.quantity}</span>
                <b>{currency}{formatINR(item.line_total)}</b>
              </div>
            ))}

            <div className="selected-summary">
              <span>Total people</span>
              <b>{latest.totalPeople}</b>
            </div>

            <div className="selected-summary">
              <span>Original price</span>
              <b>{currency}{formatINR(latest.originalAmount)}</b>
            </div>

            {latest.couponCode && (
              <div className="selected-summary">
                <span>Coupon: {latest.couponCode}</span>
                <b style={{ color: '#4ade80' }}>
                  −{currency}{formatINR(latest.discountAmount)}
                </b>
              </div>
            )}

            <div className="selected-summary">
              <span>Payable amount</span>
              <b>{currency}{formatINR(latest.amount)}</b>
            </div>

            <div className="status-pill pending">
              PENDING VERIFICATION
            </div>

            <div className="success-actions">
              <button
                className="button button-primary"
                onClick={() => setPage('status')}
              >
                View booking status
              </button>

              <button
                className="button button-quiet"
                onClick={reset}
              >
                Start another booking
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="trust-row">
        <div>
          <Ticket />
          <b>Simple booking</b>
          <span>Choose a pass in a few steps.</span>
        </div>

        <div>
          <ShieldCheck />
          <b>Clear status</b>
          <span>See your booking state.</span>
        </div>

        <div>
          <Users />
          <b>For everyone</b>
          <span>Solo, couples, families and groups.</span>
        </div>
      </section>
    </>
  )
}

