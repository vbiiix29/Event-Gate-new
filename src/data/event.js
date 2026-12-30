
// Event Gate event and ticket configuration

export const eventConfig = {
  brandName: 'EVENT GATE',
  eventName: 'The Midnight Social',
  tagline: 'A night made for the moments that matter.',
  description: 'An unforgettable evening of music, good food and great company. Choose your pass and reserve your place.',
  date: '31 December 2026',
  time: '7:00 PM onwards',
  venue: 'The Grand Celebration Hall, Gondia',
  city: 'Gondia, Maharashtra',
  supportPhone: '917755976202',
  currency: '₹',
  accent: '#70e1ff',
}

export const packages = [
  {
    id: 'single',
    name: 'Single Entry',
    people: '1 adult',
    price: 999,
    description: 'One admission pass',
  },
  {
    id: 'couple',
    name: 'Couple Entry',
    people: '2 adults',
    price: 1499,
    description: 'A pass for two',
  },
  {
    id: 'family',
    name: 'Family Package',
    people: '2 adults + 1 child',
    price: 2299,
    description: 'Make it a family night',
  },
  {
    id: 'group',
    name: 'Group Package',
    people: '5–10 people',
    price: 7999,
    description: 'Bring your whole crew',
  },
]

export const formatINR = value =>
  new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(value)
