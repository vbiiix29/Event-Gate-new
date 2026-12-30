import { useMemo, useState } from 'react'
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  MapPin,
  ShieldCheck,
  Ticket,
  Users
} from 'lucide-react'

import { eventConfig, packages, formatINR } from '../data/event'
import PackageCard from '../components/PackageCard'
import { supabase } from '../supabase'

const blankCustomer = { name: '', phone: '', email: '' }

export default function Home({ bookings, setBookings, setPage }) {
  const [selected, setSelected] = useState('single')
  const [groupSize, setGroupSize] = useState(5)
  const [customer, setCustomer] = useState(blankCustomer)
  const [step, setStep] = useState('packages')
  const [utr, setUtr] = useState('')
  const [proofName, setProofName] = useState('')
  const [preview, setPreview] = useState('')
  const [latest, setLatest] = useState(null)
  const [error, setError] = useState('')

  const chosen = packages.find(p => p.id === selected)

  const price = useMemo(
    () =>
      selected === 'group'
        ? Math.ceil((7999 / 10) * groupSize / 100) * 100 - 1
        : chosen.price,
    [selected, groupSize, chosen.price]
  )

  const update = e =>
    setCustomer(old => ({
      ...old,
      [e.target.name]:
        e.target.name === 'name'
          ? e.target.value.toUpperCase()
          : e.target.value
    }))

  const startDetails = () => {
    setError('')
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

  // Save booking to Supabase
  const submitDemo = async e => {
    e.preventDefault()
    setError('')

    if (!utr.trim() && !proofName) {
      setError('Enter a UTR number or select a payment screenshot.')
      return
    }

    try {
      const reference = `EG-${crypto.randomUUID()
        .replace(/-/g, '')
        .slice(0, 12)
        .toUpperCase()}`

      const booking = {
        id: reference,
        name: customer.name.trim().toUpperCase(),
        phone: customer.phone,
        email: customer.email.trim(),
        packageName: chosen.name,
        packageId: selected,
        groupSize: selected === 'group' ? groupSize : null,
        amount: price,
        utr: utr.trim(),
        proofName,
        status: 'Pending verification',
        createdAt: new Date().toLocaleString('en-IN')
      }

      const { error: dbError } = await supabase
        .from('bookings')
        .insert({
          booking_reference: reference,
          customer_name: booking.name,
          phone: booking.phone,
          email: booking.email || null,
          package_id: selected,
          package_name: chosen.name,
          group_size: booking.groupSize,
          amount: price,
          utr: booking.utr || null,
          proof_file_name: proofName || null,
          status: 'Pending verification'
        })

      if (dbError) throw dbError

      setBookings([booking, ...bookings])
      setLatest(booking)
      setStep('success')

    } catch (err) {
      console.error('Booking error:', err)
      setError(err.message || 'Unable to save booking.')
    }
  }

  const reset = () => {
    setStep('packages')
    setCustomer(blankCustomer)
    setUtr('')
    setProofName('')
    setPreview('')
    setLatest(null)
  }

  return (
    <>
      <section className="hero" id="home">
        <div className="hero-glow" />

        <div className="hero-content">
          <div className="eyebrow">
            <span className="live-dot" />
            THE NEXT GREAT NIGHT STARTS HERE
          </div>

          <h1>
            {eventConfig.eventName.split(' ').slice(0, -1).join(' ')}{' '}
            <em>{eventConfig.eventName.split(' ').at(-1)}</em>
          </h1>

          <p className="hero-lede">
            {eventConfig.tagline} {eventConfig.description}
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
            <span><CalendarDays />{eventConfig.date}</span>
            <span><Clock3 />{eventConfig.time}</span>
            <span><MapPin />{eventConfig.city}</span>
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
          <div className="hero-side-note">
            CURATED EXPERIENCES · 2026
          </div>
        </div>
      </section>

      <section className="booking-section" id="booking">
        <div className="section-intro">
          <div>
            <div className="eyebrow">YOUR NIGHT, YOUR WAY</div>
            <h2>Choose your <em>pass.</em></h2>
            <p>
              Pick the experience that works for you.
              Your selection is shown before you continue.
            </p>
          </div>

          <div className="secure-note">
            <ShieldCheck size={18} />
            Secure booking flow <span>·</span> Booking reference
          </div>
        </div>

        {step === 'packages' && (
          <>
            <div className="package-grid">
              {packages.map(item => (
                <PackageCard
                  key={item.id}
                  item={item}
                  selected={selected === item.id}
                  onSelect={() => setSelected(item.id)}
                />
              ))}
            </div>

            {selected === 'group' && (
              <div className="group-picker">
                <div>
                  <b>Group size</b>
                  <small>Choose between 5 and 10 people.</small>
                </div>

                <div className="stepper">
                  <button
                    onClick={() =>
                      setGroupSize(v => Math.max(5, v - 1))
                    }
                    aria-label="Decrease group size"
                  >
                    −
                  </button>

                  <strong>{groupSize} people</strong>

                  <button
                    onClick={() =>
                      setGroupSize(v => Math.min(10, v + 1))
                    }
                    aria-label="Increase group size"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            <div className="order-strip">
              <div>
                <span className="muted-label">YOUR SELECTION</span>
                <b>
                  {chosen.name}{' '}
                  {selected === 'group' ? `· ${groupSize} people` : ''}
                </b>
                <small>
                  Taxes or additional charges, if any, will be shown
                  before real payment integration.
                </small>
              </div>

              <div className="order-total">
                <span>Total</span>
                <strong>₹{formatINR(price)}</strong>
              </div>

              <button
                className="button button-primary"
                onClick={startDetails}
              >
                Continue <ArrowRight size={17} />
              </button>
            </div>
          </>
        )}

        {step === 'details' && (
          <div className="form-panel">
            <button
              className="text-back"
              onClick={() => setStep('packages')}
            >
              ← Back to passes
            </button>

            <div className="form-heading">
              <span className="step-label">STEP 01 / 02</span>
              <h3>Your details</h3>
              <p>Enter your booking details.</p>
            </div>

            <div className="selected-summary">
              <span>
                {chosen.name}
                {selected === 'group' ? ` · ${groupSize} people` : ''}
              </span>
              <b>₹{formatINR(price)}</b>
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
                  onChange={e =>
                    setCustomer(v => ({
                      ...v,
                      phone: e.target.value.replace(/\D/g, '').slice(0, 10)
                    }))
                  }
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

              <button
                className="button button-primary full"
                type="submit"
              >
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
              <p>This is a frontend demonstration. No payment will be processed.</p>
            </div>

            <div className="payment-demo">
              <div className="payment-amount">
                <span>DEMO AMOUNT</span>
                <strong>₹{formatINR(price)}</strong>
                <small>{chosen.name}</small>
              </div>

              <div className="qr-placeholder">
                <Ticket size={34} />
                <b>UPI QR PLACEHOLDER</b>
                <small>Add your approved payment QR image later.</small>
              </div>
            </div>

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
                Payment screenshot <span>(optional for demo)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={e => {
                    const f = e.target.files?.[0]
                    setProofName(f?.name || '')
                    setPreview(f ? URL.createObjectURL(f) : '')
                  }}
                />
              </label>

              {preview && (
                <div className="proof-preview full">
                  <img
                    src={preview}
                    alt="Selected payment screenshot preview"
                  />
                  <span>{proofName}</span>
                </div>
              )}

              <p className="demo-warning full">
                Demo only: this saves booking details to Supabase.
                It does not verify payment, reserve inventory or send a ticket.
                The screenshot itself is not uploaded yet.
              </p>

              {error && <p className="form-error full">{error}</p>}

              <button
                className="button button-primary full"
                type="submit"
              >
                Submit booking <ArrowRight size={17} />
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

            <div className="selected-summary">
              <span>{latest.packageName}</span>
              <b>₹{formatINR(latest.amount)}</b>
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
