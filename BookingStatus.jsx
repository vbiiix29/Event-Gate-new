import { useState } from 'react'
import { Search, Ticket, Clock3 } from 'lucide-react'
import { formatINR } from '../data/event'

export default function BookingStatus({ bookings }) {
  const [reference, setReference] = useState('')
  const [phone, setPhone] = useState('')
  const [result, setResult] = useState(null)
  const [searched, setSearched] = useState(false)
  const search = e => { e.preventDefault(); const found = bookings.find(b => b.id.toLowerCase() === reference.trim().toLowerCase() && b.phone === phone); setResult(found || null); setSearched(true) }
  return <main className="inner-page"><div className="inner-heading"><span className="eyebrow">CUSTOMER PORTAL</span><h1>Track your <em>booking.</em></h1><p>Enter the reference and mobile number used in this browser demo.</p></div><section className="form-panel status-panel"><form onSubmit={search} className="form-grid"><label className="field full">Booking reference<input value={reference} onChange={e => setReference(e.target.value.toUpperCase())} placeholder="EG-XXXXXXXX" required/></label><label className="field full">Registered mobile number<input value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" placeholder="10-digit mobile number" required/></label><button className="button button-primary full" type="submit"><Search size={17}/> Find booking</button></form>
    {searched && (result ? <div className="status-result"><div className="result-top"><div><span className="muted-label">BOOKING FOUND</span><h3>{result.id}</h3></div><span className="status-pill pending">{result.status}</span></div><div className="result-grid"><div><small>Customer</small><b>{result.name}</b></div><div><small>Package</small><b>{result.packageName}</b></div><div><small>Amount</small><b>₹{formatINR(result.amount)}</b></div><div><small>Submitted</small><b>{result.createdAt}</b></div></div><p className="demo-warning">This is browser-only demo data. It may disappear when browser data is cleared or when you use another device.</p></div> : <p className="form-error">No matching booking found in this browser. Check the reference and mobile number.</p>)}
    <div className="status-footnote"><Clock3 size={16}/> Real-time status lookup will require a secure backend.</div></section></main>
}
