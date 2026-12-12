import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { dateAgo, findQuote, readBook, writeBook } from '../lib/book.js'
import type { Quote } from '../lib/pricing.js'
import { reportOn } from '../lib/reports.js'

export default defineTool({
  description:
    'Add a quote or update one. Never use it while drafting a customer message. Send only the details Suresh gave you and leave the rest empty. A new quote needs customer, job and material.',
  inputSchema: z.object({
    id: z.string().min(1).describe('For example Q-127'),
    customer: z.string().nullish(),
    job: z.string().nullish(),
    material: z.string().nullish().describe('structural steel, crca, copper, aluminium or another plain name'),
    weightKg: z.number().positive().nullish().describe('Total material weight in kg'),
    basisRate: z.number().positive().nullish().describe('Material rate per kg the quote was built on'),
    basisGst: z.enum(['included', 'excluded', 'unknown']).nullish().describe('Whether basisRate had GST inside it'),
    quotedRatePerKg: z.number().positive().nullish().describe('Selling rate per kg given to the customer, before GST'),
    otherCostPerKg: z.number().nonnegative().nullish().describe('Labour, consumables and overheads per kg'),
    quotedDaysAgo: z.number().int().min(0).nullish().describe('How many days ago it was quoted, 0 for today'),
    validDays: z.number().int().positive().nullish(),
    status: z.enum(['open', 'accepted', 'closed']).nullish().describe('closed means lost, finished or dropped'),
    notes: z.string().nullish(),
  }),
  execute({ id, quotedDaysAgo, ...given }) {
    const book = readBook()
    const changes = Object.fromEntries(Object.entries(given).filter(([, value]) => value != null)) as Partial<Quote>
    if (changes.material) changes.material = changes.material.trim().toLowerCase()
    if (quotedDaysAgo != null) changes.quotedOn = dateAgo(quotedDaysAgo)

    let quote = findQuote(book, id)
    if (quote) {
      // A new selling rate on top of an old material rate would make every later margin figure wrong
      const repriced = changes.quotedRatePerKg && quote.quotedRatePerKg && changes.quotedRatePerKg !== quote.quotedRatePerKg
      if (repriced && !changes.basisRate)
        return `Not saved. ${quote.id} is already quoted at ₹${quote.quotedRatePerKg} per kg. If this is only a draft, do not save it. If the customer has agreed to the new rate, ask Suresh which material rate it is based on and send both.`
      if (repriced && !changes.quotedOn) changes.quotedOn = dateAgo(0)
      Object.assign(quote, changes)
    } else {
      if (!changes.customer || !changes.job || !changes.material)
        return `${id} is new. Ask Suresh for the customer, the job and the material before saving it.`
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
