import { useMemo, useState } from 'react'
import { ArrowRight, CalendarDays, CheckCircle2, Clock3, MapPin, ShieldCheck, Ticket, Users } from 'lucide-react'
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
  const price = useMemo(() => selected === 'group' ? Math.ceil((7999 / 10) * groupSize / 100) * 100 - 1 : chosen.price, [selected, groupSize, chosen.price])

  const update = e => setCustomer(old => ({ ...old, [e.target.name]: e.target.name === 'name' ? e.target.value.toUpperCase() : e.target.value }))
  const startDetails = () => { setError(''); setStep('details'); document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' }) }
  const submitDetails = e => {
    e.preventDefault()
    if (!/^[6-9]\d{9}$/.test(customer.phone)) return setError('Enter a valid 10-digit Indian mobile number.')
    if (customer.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) return setError('Enter a valid email address or leave it blank.')
    setError(''); setStep('payment')
  }
 
  const submitDemo = async (e) => {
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
