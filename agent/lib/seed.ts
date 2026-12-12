import type { Price, Quote, Rumour } from './pricing.js'

type Aged<T, K extends keyof T> = Omit<T, K> & { daysAgo: number }

// The sample desk from the brief. Dates are stored as "days ago" so the story
// stays the same no matter which day someone runs the project for the first time.
export const seedQuotes: Aged<Quote, 'quotedOn'>[] = [
  {
    id: 'Q-118',
    customer: 'Narmada Polymers',
    job: 'shed structure',
    material: 'structural steel',
    weightKg: 18_000,
    basisRate: 58,
    basisGst: 'unknown',
    quotedRatePerKg: 82,
    otherCostPerKg: null,
    daysAgo: 22,
    validDays: null,
    status: 'open',
    notes: 'Customer said "approval next week" twice.',
  },
  {
    id: 'Q-121',
    customer: 'Shakti Switchgear',
    job: '40 panel enclosures in 2 mm CRCA sheet',
    material: 'crca',
    weightKg: null,
    basisRate: 64,
    basisGst: 'unknown',
    quotedRatePerKg: null,
    otherCostPerKg: null,
    daysAgo: 9,
    validDays: 15,
    status: 'open',
    notes: '',
  },
  {
    id: 'Q-124',
    customer: 'Vidyut Controls',
    job: 'copper busbars',
    material: 'copper',
    weightKg: 1_200,
    basisRate: 890,
    basisGst: 'unknown',
    quotedRatePerKg: null,
    otherCostPerKg: null,
    daysAgo: 30,
    validDays: 15,
    status: 'open',
    notes: 'Customer just replied "Ok, go ahead at your quoted rate." Suresh has not answered yet.',
  },
  {
    id: 'Q-126',
    customer: 'a warehouse owner (name not recorded)',
    job: 'mezzanine floor',
    material: 'structural steel',
    weightKg: 6_000,
    basisRate: null,
    basisGst: 'unknown',
    quotedRatePerKg: null,
    otherCostPerKg: null,
    daysAgo: 3,
    validDays: null,
    status: 'open',
    notes: 'Suresh wrote "rate approx, check."',
  },
]

const mahalaxmi = {
  dealer: 'Mahalaxmi Steel',
  gst: 'excluded',
  delivery: 'unknown',
  payment: 'unknown',
  daysAgo: 0,
} as const

export const seedPrices: Aged<Price, 'date'>[] = [
  { ...mahalaxmi, material: 'structural steel', product: 'angle', ratePerKg: 61 },
  { ...mahalaxmi, material: 'structural steel', product: 'channel', ratePerKg: 62.5 },
  { ...mahalaxmi, material: 'crca', product: 'crca sheet', ratePerKg: 67 },
  {
    dealer: 'Shree Metals',
    material: 'copper',
    product: 'rod',
    ratePerKg: 848,
    gst: 'unknown',
    delivery: 'ex_godown',
    payment: 'cash',
    daysAgo: 1,
  },
]

export const seedRumours: Aged<Rumour, 'date'>[] = [
  {
    dealer: 'Mahalaxmi Steel',
    materials: ['structural steel', 'crca'],
    changePerKg: 1,
    text: 'Kal se ₹1 aur badhega shayad.',
    daysAgo: 0,
  },
]
