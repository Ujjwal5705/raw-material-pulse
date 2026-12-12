export const GST_PERCENT = 18
export const ALERT_RUPEES = 10_000
export const DEFAULT_VALID_DAYS = 15
export const STALE_PRICE_DAYS = 7
export const ODD_JUMP_PERCENT = 10

export type Gst = 'included' | 'excluded' | 'unknown'

export type Quote = {
  id: string
  customer: string
  job: string
  material: string
  weightKg: number | null
  basisRate: number | null
  basisGst: Gst
  quotedRatePerKg: number | null
  otherCostPerKg: number | null
  quotedOn: string
  validDays: number | null
  status: 'open' | 'accepted' | 'closed'
  notes: string
}

export type Price = {
  dealer: string
  material: string
  product: string
  ratePerKg: number
  gst: Gst
  delivery: 'delivered' | 'ex_godown' | 'unknown'
  payment: 'cash' | 'credit' | 'unknown'
  date: string
}

export type Rumour = {
  dealer: string
  materials: string[]
  changePerKg: number | null
  text: string
  date: string
}

export type Range = { low: number, high: number }

export type Assessment = {
  verdict: 'costs_more' | 'costs_less' | 'small_move' | 'need_info'
  missing: string[]
  ageDays: number
  daysLeft: number
  prices: Price[]
  changePerKg: Range | null
  impact: Range | null
  // Extra cost if the quote's rate had GST inside it and the dealer's does not
  worstImpact: number | null
  rateToKeepMargin: Range | null
  leftAfterMaterial: Range | null
  profit: Range | null
  rumours: Rumour[]
}

export const round = (n: number) => Math.round(n * 100) / 100

export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

export const withoutGst = (rate: number, gst: Gst) =>
  gst === 'included' ? rate / (1 + GST_PERCENT / 100) : rate

const scale = (r: Range, by: number): Range => ({ low: round(r.low * by), high: round(r.high * by) })

// Latest firm rate for each dealer and product. Old ones only count when nothing recent exists.
export function currentPrices(material: string, prices: Price[], today: string): Price[] {
  const latest = new Map<string, Price>()
  for (const p of prices) {
    if (p.material !== material) continue
    const key = `${p.dealer}|${p.product}`.toLowerCase()
    const seen = latest.get(key)
    if (!seen || p.date >= seen.date) latest.set(key, p)
  }
  const all = [...latest.values()]
  const recent = all.filter((p) => daysBetween(p.date, today) <= STALE_PRICE_DAYS)
  return recent.length ? recent : all
}

// When one side does not mention GST we assume it matches the other side.
// worstPerKg shows how bad it gets if that assumption is wrong.
function compare(quote: Quote, price: Price) {
  const basis = quote.basisRate!
  const priceGst = price.gst === 'unknown' ? quote.basisGst : price.gst
  const basisGst = quote.basisGst === 'unknown' ? price.gst : quote.basisGst
  const now = withoutGst(price.ratePerKg, priceGst)
  const likely = now - withoutGst(basis, basisGst)
  const worst =
    withoutGst(price.ratePerKg, price.gst) -
    withoutGst(basis, quote.basisGst === 'unknown' ? 'included' : quote.basisGst)
  return { now, likely, worst }
}

export function assess(quote: Quote, prices: Price[], rumours: Rumour[], today: string): Assessment {
  const ageDays = daysBetween(quote.quotedOn, today)
  const current = currentPrices(quote.material, prices, today)
  const missing: string[] = []
  if (quote.basisRate === null) missing.push('the material rate this quote was built on')
  if (quote.weightKg === null) missing.push('the total material weight')
  if (!current.length) missing.push(`a dealer rate for ${quote.material}`)

  const result: Assessment = {
    verdict: 'need_info',
    missing,
    ageDays,
    daysLeft: (quote.validDays ?? DEFAULT_VALID_DAYS) - ageDays,
    prices: current,
    changePerKg: null,
    impact: null,
    worstImpact: null,
    rateToKeepMargin: null,
    leftAfterMaterial: null,
    profit: null,
    rumours: rumours.filter(
      (r) => r.materials.includes(quote.material) && daysBetween(r.date, today) <= STALE_PRICE_DAYS,
    ),
  }
  if (quote.basisRate === null || !current.length) return result

  const gaps = current.map((p) => compare(quote, p))
  const change = {
    low: round(Math.min(...gaps.map((g) => g.likely))),
    high: round(Math.max(...gaps.map((g) => g.likely))),
  }
  result.changePerKg = change

  if (quote.quotedRatePerKg !== null) {
    const now = gaps.map((g) => g.now)
    const left = {
      low: round(quote.quotedRatePerKg - Math.max(...now)),
      high: round(quote.quotedRatePerKg - Math.min(...now)),
    }
    result.rateToKeepMargin = {
      low: round(quote.quotedRatePerKg + change.low),
      high: round(quote.quotedRatePerKg + change.high),
    }
    if (quote.weightKg !== null) {
      result.leftAfterMaterial = scale(left, quote.weightKg)
      if (quote.otherCostPerKg !== null) {
        const other = quote.otherCostPerKg
        result.profit = scale({ low: left.low - other, high: left.high - other }, quote.weightKg)
      }
    }
  }

  if (quote.weightKg === null) return result

  const impact = scale(change, quote.weightKg)
  const worst = Math.round(Math.max(...gaps.map((g) => g.worst)) * quote.weightKg)
  result.impact = impact
  if (worst > impact.high + 1) result.worstImpact = worst
  result.verdict =
    impact.high >= ALERT_RUPEES ? 'costs_more' : impact.low <= -ALERT_RUPEES ? 'costs_less' : 'small_move'
  return result
}

// A big jump from the last known rate is more often a misread GST or unit than a real move.
export function oddJump(price: Price, lastRate: number | null): string | null {
  if (!lastRate) return null
  const percent = (price.ratePerKg / lastRate - 1) * 100
  if (Math.abs(percent) < ODD_JUMP_PERCENT) return null
  const gstSized = Math.abs(percent - GST_PERCENT) < 3 || Math.abs(percent + 15.25) < 3
  return (
    `${price.product} at ₹${price.ratePerKg} is ${round(percent)}% away from the last known ₹${lastRate}. ` +
    (gstSized
      ? 'That is about the size of GST, so check whether one of them includes GST.'
      : 'Check the number and the unit with the dealer.')
  )
}

export const rupees = (n: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2, minimumFractionDigits: 0 }).format(n)

const span = (r: Range, show = rupees) => (r.low === r.high ? show(r.low) : `${show(r.low)} to ${show(r.high)}`)

// Says "₹54,000 to ₹81,000 more" or "₹50,400 less" so nobody has to read a minus sign
function moved(r: Range): string {
  if (r.low >= 0) return `${span(r)} more`
  if (r.high <= 0) return `${span({ low: -r.high, high: -r.low })} less`
  return `anywhere from ${rupees(-r.low)} less to ${rupees(r.high)} more`
}

export function describePrice(p: Price, today: string): string {
  const age = daysBetween(p.date, today)
  const when = age <= 0 ? 'today' : age === 1 ? 'yesterday' : `${age} days ago`
  const gst = { included: 'GST included', excluded: 'GST not included', unknown: 'GST not mentioned' }[p.gst]
  const delivery = { delivered: 'delivered', ex_godown: 'ex-godown', unknown: '' }[p.delivery]
  const payment = { cash: 'cash price', credit: 'on credit', unknown: '' }[p.payment]
  const stale = age > STALE_PRICE_DAYS ? 'OLD RATE, ask for a fresh one' : ''
  const details = [when, gst, delivery, payment, stale].filter(Boolean).join(', ')
  return `${p.dealer} ${p.product} ${rupees(p.ratePerKg)}/kg (${details})`
}

// The things that turn a good looking job into a bad one after the customer has said yes
export function beforeYes(quote: Quote, a: Assessment, today: string): string[] {
  const checks: string[] = []
  if (a.daysLeft < 0) checks.push('The quote has expired, so he is free to honour it or revise it.')
  if (a.worstImpact !== null)
    checks.push(`Suresh must look at his own working for ${quote.id}: did ${rupees(quote.basisRate!)} include GST? Only he knows, not the customer.`)
  if (a.prices.some((p) => p.gst === 'unknown')) checks.push('Ask the dealer if his rate is plus GST.')
  if (a.prices.some((p) => p.delivery === 'ex_godown')) checks.push('Add transport, the dealer rate is ex-godown.')
  if (a.prices.some((p) => p.payment === 'cash')) checks.push('The dealer rate needs cash payment.')
  if (a.prices.some((p) => daysBetween(p.date, today) > 0)) checks.push('The rate is not from today, get a fresh one and lock it.')
  if (a.prices.length) checks.push(`The dealer rate is for ${a.prices.map((p) => p.product).join(' and ')}. Make sure that is what this job needs.`)
  return checks
}

// Plain text that the agent can repeat as it is. All numbers are worked out here, never by the model.
export function describeQuote(quote: Quote, a: Assessment, today: string): string {
  const lines = [`${quote.id}, ${quote.job} for ${quote.customer} (${quote.status})`]
  const validity =
    a.daysLeft < 0 ? `expired ${-a.daysLeft} days ago` : a.daysLeft === 0 ? 'expires today' : `${a.daysLeft} days left`
  const assumed = quote.validDays === null ? `, assuming the usual ${DEFAULT_VALID_DAYS} day validity` : ''
  lines.push(`Quoted ${a.ageDays} days ago, ${validity}${assumed}.`)
  lines.push(
    {
      costs_more: 'VERDICT: material now costs more than quoted. Needs attention.',
      costs_less:
        a.worstImpact !== null && a.worstImpact > 0
          ? 'VERDICT: looks cheaper than quoted, but that depends on the GST check below.'
          : 'VERDICT: material now costs less than quoted. More room for Suresh, but the quote may look expensive to the customer.',
      small_move: `VERDICT: small change, under ${rupees(ALERT_RUPEES)}. Not worth a call.`,
      need_info: 'VERDICT: cannot be judged yet, details are missing.',
    }[a.verdict],
  )
  if (a.missing.length) lines.push(`Missing: ${a.missing.join(', ')}. Ask Suresh, do not guess.`)
  if (quote.weightKg !== null) lines.push(`Weight: ${quote.weightKg.toLocaleString('en-IN')} kg of ${quote.material}.`)
  if (quote.basisRate !== null) lines.push(`Buying rate it was built on: ${quote.material} at ${rupees(quote.basisRate)}/kg (GST ${quote.basisGst}).`)
  if (quote.quotedRatePerKg !== null) lines.push(`Selling rate given to the customer: ${rupees(quote.quotedRatePerKg)}/kg.`)
  if (a.prices.length) lines.push(`Rates now: ${a.prices.map((p) => describePrice(p, today)).join(', ')}.`)
  if (a.changePerKg) lines.push(`Material change: ${moved(a.changePerKg)} per kg.`)
  if (a.impact) lines.push(`On this job: ${moved(a.impact)} in material cost.`)
  if (a.impact && a.prices.length > 1) lines.push('It is a range because the final number depends on which dealer and section he buys.')
  if (a.worstImpact !== null)
    lines.push(
      `GST CHECK: if his ${rupees(quote.basisRate!)} was before GST, the figure above is right. If his ${rupees(quote.basisRate!)} INCLUDED GST, material costs ${moved({ low: a.worstImpact, high: a.worstImpact })} on this job instead.`,
    )
  if (quote.weightKg !== null && a.verdict === 'need_info')
    lines.push(`The change on this job is NOT KNOWN. Only to show the size of the job: if the rate moved by ₹1/kg it would mean ${rupees(quote.weightKg)}.`)
  if (a.leftAfterMaterial) lines.push(`Left for labour, overheads and profit after material: ${span(a.leftAfterMaterial)}.`)
  if (a.profit) lines.push(`Profit after his other costs of ${rupees(quote.otherCostPerKg!)}/kg: ${span(a.profit)}.`)
  else if (a.impact) lines.push('Profit is NOT KNOWN because his selling rate or other costs are not recorded. Do not call this quote a loss or a profit.')
  if (a.rateToKeepMargin && a.verdict !== 'small_move')
    lines.push(`Selling rate that keeps the original margin: ${span(a.rateToKeepMargin)} per kg (he quoted ${rupees(quote.quotedRatePerKg!)}).`)
  for (const r of a.rumours) {
    const size = r.changePerKg && quote.weightKg && a.impact ? `, if true ${moved({ low: r.changePerKg * quote.weightKg, high: r.changePerKg * quote.weightKg })} on this job.` : ''
    lines.push(`Rumour, not counted above: ${r.dealer} said "${r.text}"${size}`)
  }
  if (quote.notes) lines.push(`Note: ${quote.notes}`)
  return lines.join('\n')
}

// Every rupee amount in a customer message must match a number we can explain
export function amountsToQuestion(message: string, known: (number | null | undefined)[]): string[] {
  const money = /(?:₹|\brs\.?|\binr)\s*(\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?)\s*(?:\/-|\/\s*kg|per\s*kg|rupees|lakh)/gi
  return [...message.matchAll(money)]
    .filter((m) => {
      const amount = Number((m[1] ?? m[2])!.replaceAll(',', ''))
      return !known.some((k) => k != null && Math.abs(Math.abs(k) - amount) < 0.01)
    })
    .map((m) => m[0].trim())
}

// The model sometimes reads "+ GST" as GST included, which flips a loss into a saving.
// When the dealer's words are clear they win. Null means mixed or unclear, so the model's reading stays.
export function gstInWords(message: string): Gst | null {
  if (!/gst|tax|जीएसटी|જીએસટી/i.test(message)) return 'unknown'
  const extra = /(\+|plus|without|excluding|excl\.?|not incl\w*)\s*(of\s*)?(gst|tax)|(gst|tax)\s*(extra|alag|excluded|additional)/i.test(message)
  const inside = /(\bwith|\bincl\w*\.?|inclusive of)\s*(of\s*)?(gst|tax)|(gst|tax)\s*(incl\w*|ke saath|ke sath|saathe|sathe)/i.test(message)
  if (extra === inside) return null
  return extra ? 'excluded' : 'included'
}

// Keeps rates and quotes of the same metal together. The product name wins, so a CRCA rate
// can never be compared with an angle quote. Metals not listed here keep their own name.
export function metalName(material: string, product = ''): string {
  const name = material.trim().toLowerCase()
  const both = `${product} ${name}`.toLowerCase()
  if (/alumin/.test(both)) return 'aluminium'
  if (/crca|cold rolled/.test(both)) return 'crca'
  if (/copper/.test(both)) return 'copper'
  return /^(ms|mild steel|steel|structural.*)$/.test(name) ? 'structural steel' : name
}
