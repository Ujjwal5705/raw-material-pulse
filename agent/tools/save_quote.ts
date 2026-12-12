import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { dateAgo, findQuote, readBook, writeBook } from '../lib/book.js'
import { metalName, type Quote } from '../lib/pricing.js'
import { reportOn } from '../lib/reports.js'

export default defineTool({
  description:
    'Add a quote or update one. Never use it while drafting a customer message. Send only the details Suresh gave you and leave the rest empty. A new quote needs customer, job and material. Example: "Q-140, Mehta Engineering, main gate, 500 kg, steel 60 pe banaya, customer ko 85 bola" means customer Mehta Engineering, job main gate, buyingRatePerKg 60, sellingRatePerKg 85.',
  inputSchema: z.object({
    id: z.string().min(1).describe('For example Q-127'),
    customer: z.string().nullish(),
    job: z.string().nullish().describe('What is being made, for example window frames'),
    material: z.string().nullish().describe('structural steel, crca, copper, aluminium or another plain name'),
    weightKg: z.number().positive().nullish().describe('Total material weight in kg'),
    buyingRatePerKg: z
      .number()
      .positive()
      .nullable()
      .describe('What the raw metal cost per kg when he made the quote. A rate said next to a metal name belongs here. Null if he did not say it.'),
    buyingRateGst: z.enum(['included', 'excluded', 'unknown']).nullish().describe('Whether the buying rate had GST inside it'),
    sellingRatePerKg: z
      .number()
      .positive()
      .nullish()
      .describe('What the customer pays per kg for the finished work, before GST. Empty unless he says it is his price to the customer.'),
    otherCostPerKg: z.number().nonnegative().nullish().describe('Labour, consumables and overheads per kg'),
    quotedDaysAgo: z.number().int().min(0).nullish().describe('How many days ago it was quoted, 0 for today'),
    validDays: z.number().int().positive().nullish(),
    status: z.enum(['open', 'accepted', 'closed']).nullish().describe('closed means lost, finished or dropped'),
    notes: z.string().nullish(),
  }),
  execute({ id, quotedDaysAgo, buyingRatePerKg, buyingRateGst, sellingRatePerKg, ...rest }) {
    const book = readBook()
    const given = { ...rest, basisRate: buyingRatePerKg, basisGst: buyingRateGst, quotedRatePerKg: sellingRatePerKg }
    const changes = Object.fromEntries(Object.entries(given).filter(([, value]) => value != null)) as Partial<Quote>
    if (changes.material) changes.material = metalName(changes.material)
    if (quotedDaysAgo != null) changes.quotedOn = dateAgo(quotedDaysAgo)

    let quote = findQuote(book, id)
    if (quote) {
      // A new selling rate on top of an old material rate would make every later margin figure wrong
      const repriced = changes.quotedRatePerKg && quote.quotedRatePerKg && changes.quotedRatePerKg !== quote.quotedRatePerKg
      if (repriced && !changes.basisRate)
        return `Not saved. ${quote.id} is already quoted at ₹${quote.quotedRatePerKg} per kg. If this is only a draft, do not save it. If the customer has agreed to the new rate, ask Suresh which buying rate it is based on and send both.`
      if (repriced && !changes.quotedOn) changes.quotedOn = dateAgo(0)
      Object.assign(quote, changes)
    } else {
      if (!changes.customer || !changes.job || !changes.material) {
        const missing = (['customer', 'job', 'material'] as const).filter((k) => !changes[k])
        return `Not saved. ${id} is new and ${missing.join(' and ')} was left empty. If Suresh already said it, call again with it. If not, ask him.`
      }
      quote = {
        id: id.trim().toUpperCase(),
        customer: changes.customer,
        job: changes.job,
        material: changes.material,
        weightKg: null,
        basisRate: null,
        basisGst: 'unknown',
        quotedRatePerKg: null,
        otherCostPerKg: null,
        quotedOn: dateAgo(0),
        validDays: null,
        status: 'open',
        notes: '',
        ...changes,
      }
      book.quotes.push(quote)
    }
    writeBook(book)
    return `Saved.\n\n${reportOn(book, [quote])[0]!.text}`
  },
})
