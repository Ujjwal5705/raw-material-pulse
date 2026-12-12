import assert from 'node:assert/strict'
import { test } from 'node:test'
import { amountsToQuestion, assess, beforeYes, currentPrices, describeQuote, gstInWords, metalName, oddJump, withoutGst, type Price, type Quote } from '../agent/lib/pricing.ts'
import { plain } from '../agent/lib/plain.ts'
import { seedPrices, seedQuotes, seedRumours } from '../agent/lib/seed.ts'

const today = '2026-03-31'
const ago = (days: number) => new Date(Date.parse(today) - days * 86_400_000).toISOString().slice(0, 10)
const prices: Price[] = seedPrices.map(({ daysAgo, ...p }) => ({ ...p, date: ago(daysAgo) }))
const rumours = seedRumours.map(({ daysAgo, ...r }) => ({ ...r, date: ago(daysAgo) }))
const quote = (id: string, changes: Partial<Quote> = {}): Quote => {
  const { daysAgo, ...q } = seedQuotes.find((s) => s.id === id)!
  return { ...q, quotedOn: ago(daysAgo), ...changes }
}
const check = (q: Quote, p = prices) => assess(q, p, rumours, today)

test('Q-118 costs 54,000 to 81,000 more and the rumour stays out of it', () => {
  const a = check(quote('Q-118'))
  assert.equal(a.verdict, 'costs_more')
  assert.deepEqual(a.changePerKg, { low: 3, high: 4.5 })
  assert.deepEqual(a.impact, { low: 54_000, high: 81_000 })
  assert.deepEqual(a.rateToKeepMargin, { low: 85, high: 86.5 })
  assert.deepEqual(a.leftAfterMaterial, { low: 351_000, high: 378_000 })
  assert.equal(a.profit, null)
  assert.equal(a.daysLeft, -7)
  assert.equal(a.rumours.length, 1)
})

test('Q-121 has no weight so there is no total, only a change per kg', () => {
  const a = check(quote('Q-121'))
  assert.equal(a.verdict, 'need_info')
  assert.deepEqual(a.changePerKg, { low: 3, high: 3 })
  assert.equal(a.impact, null)
  assert.equal(a.daysLeft, 6)
})

test('Q-124 looks 50,400 cheaper but turns into a loss if GST was mixed up', () => {
  const a = check(quote('Q-124'))
  assert.equal(a.verdict, 'costs_less')
  assert.deepEqual(a.impact, { low: -50_400, high: -50_400 })
  // 848 - 890 / 1.18 = 93.76 per kg on 1,200 kg
  assert.equal(a.worstImpact, 112_515)
  const settled = check(quote('Q-124', { basisGst: 'excluded' }))
  assert.equal(settled.worstImpact, null)
})

test('Q-126 is never judged without a basis rate', () => {
  const a = check(quote('Q-126'))
  assert.equal(a.verdict, 'need_info')
  assert.equal(a.changePerKg, null)
  assert.match(describeQuote(quote('Q-126'), a, today), /NOT KNOWN.*₹6,000/)
})

test('GST is removed from both sides when both are known', () => {
  assert.equal(withoutGst(118, 'included'), 100)
  const withGst: Price[] = [{ ...prices[0]!, ratePerKg: 70.8, gst: 'included' }]
  const a = check(quote('Q-118', { basisGst: 'excluded' }), withGst)
  assert.deepEqual(a.changePerKg, { low: 2, high: 2 })
  assert.equal(a.worstImpact, null)
})

test('profit appears once other costs are known', () => {
  assert.deepEqual(check(quote('Q-118', { otherCostPerKg: 15 })).profit, { low: 81_000, high: 108_000 })
})

test('a small move on a small job is left alone', () => {
  assert.equal(check(quote('Q-118', { weightKg: 500 })).verdict, 'small_move')
})

test('a newer rate replaces the old one and stale rates drop out', () => {
  const list: Price[] = [
    { ...prices[0]!, ratePerKg: 50, date: ago(20) },
    { ...prices[1]!, ratePerKg: 55, date: ago(3) },
    { ...prices[1]!, ratePerKg: 56, date: ago(1) },
  ]
  assert.deepEqual(currentPrices('structural steel', list, today).map((p) => p.ratePerKg), [56])
  assert.deepEqual(currentPrices('structural steel', list.slice(0, 1), today).map((p) => p.ratePerKg), [50])
})

test('a new material needs no new code', () => {
  const a = check(quote('Q-118', { material: 'aluminium', basisRate: 240, weightKg: 1_000 }), [
    { ...prices[0]!, material: 'aluminium', product: 'section', ratePerKg: 252 },
  ])
  assert.deepEqual(a.impact, { low: 12_000, high: 12_000 })
})

test('a GST sized jump is called out', () => {
  assert.match(oddJump({ ...prices[0]!, ratePerKg: 72 }, 61)!, /includes GST/)
  assert.match(oddJump({ ...prices[0]!, ratePerKg: 6_100 }, 61)!, /unit/)
  assert.equal(oddJump({ ...prices[0]!, ratePerKg: 62 }, 61), null)
})

test('Q-124 comes with a checklist and never a plain go ahead', () => {
  const a = check(quote('Q-124'))
  assert.match(describeQuote(quote('Q-124'), a, today), /If his ₹890 INCLUDED GST, material costs ₹1,12,515 more/)
  assert.match(describeQuote(quote('Q-124'), a, today), /1,200 kg of copper/)
  const text = beforeYes(quote('Q-124'), a, today).join(' ')
  assert.match(text, /expired/)
  assert.match(text, /ex-godown/)
  assert.match(text, /cash/)
  assert.match(text, /rod/)
})

test('GST wording is read from the dealer message itself', () => {
  const cases: [string, ReturnType<typeof gstInWords>][] = [
    ['Aaj ka rate: Angle ₹61, Channel ₹62.50, CRCA ₹67 + GST. Kal se ₹1 aur badhega shayad.', 'excluded'],
    ['Aluminium section 25500 per quintal + GST, delivered', 'excluded'],
    ['Angle 61 gst alag', 'excluded'],
    ['Channel 62 without GST', 'excluded'],
    ['Angle 72 with GST', 'included'],
    ['Angle 72 incl. GST', 'included'],
    ['Angle 72 GST ke saath', 'included'],
    ['Copper rod ₹848/kg ex-godown, cash payment. Market weak this week.', 'unknown'],
    ['Angle 61 + GST, channel 73 with GST', null],
    ['एंगल 61 जीएसटी अलग', null],
  ]
  for (const [message, gst] of cases) assert.equal(gstInWords(message), gst, message)
})

test('the product name decides the metal', () => {
  assert.equal(metalName('structural steel', 'CRCA'), 'crca')
  assert.equal(metalName('Steel', 'angle'), 'structural steel')
  assert.equal(metalName('aluminium', 'angle'), 'aluminium')
  assert.equal(metalName('Brass', 'plate'), 'brass')
})

test('fancy characters are cleaned before amounts are checked', () => {
  assert.equal(plain('**₹15\u202f30\u202f000** for Q\u2011118'), '₹15,30,000 for Q-118')
})

test('a customer message cannot carry an amount nobody can explain', () => {
  const known = [85, 82, 1_530_000, null]
  assert.deepEqual(amountsToQuestion('Old rate ₹82/kg, new rate Rs. 85 per kg, total ₹15,30,000.', known), [])
  assert.deepEqual(amountsToQuestion('Valid for 7 days, 18 tonnes, quote Q-118.', known), [])
  assert.deepEqual(amountsToQuestion('New rate ₹84/kg, or 87 per kg.', known), ['₹84', '87 per kg'])
  assert.deepEqual(amountsToQuestion('Total ₹15.3 lakh', known), ['₹15.3'])
})
