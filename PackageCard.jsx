import { Check, Users } from 'lucide-react'
import { formatINR } from '../data/event'

export default function PackageCard({ item, selected, onSelect, price }) {
  return <button type="button" className={`package-card ${selected ? 'selected' : ''}`} onClick={onSelect} aria-pressed={selected}>
    <span className="package-check">{selected ? <Check size={15}/> : '+'}</span>
    <span className="package-name">{item.name}</span>
    <span className="package-people"><Users size={14}/>{item.people}</span>
    <strong className="package-price">₹{formatINR(price ?? item.price)}</strong>
    <span className="package-description">{item.description}</span>
    <span className="package-action">{selected ? 'Selected' : 'Choose pass'}</span>
  </button>
}
