import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { dateAgo, readBook, today, writeBook } from '../lib/book.js'
import { currentPrices, describePrice, gstInWords, metalName, oddJump, round, type Price } from '../lib/pricing.js'
import { live, reportOn } from '../lib/reports.js'

const kgIn = { kg: 1, quintal: 100, tonne: 1_000 }
const materialHelp =
  'Lower case family name. Use "structural steel" for angle, channel, beam and plate, "crca" for CRCA sheet, "copper" for rod and busbar, "aluminium" for aluminium. Use the plain name for anything else.'

export default defineTool({
  description:
    'Save the rates from one dealer message. Put firm rates in prices and guesses about the future in rumours. Returns the quotes these rates affect, and holds back any rate that looks misread.',
  inputSchema: z.object({
    dealer: z.string().min(1),
    message: z.string().min(1).describe("The dealer's message, copied word for word"),
    daysAgo: z.number().int().min(0).max(365).describe('0 if the message is from today, 1 for yesterday'),
    prices: z.array(
      z.object({
        material: z.string().min(1).describe(materialHelp),
        product: z.string().min(1).describe('What exactly is priced, for example angle, channel, rod'),
        rate: z.number().positive().describe('The number exactly as the dealer wrote it'),
        per: z.enum(['kg', 'quintal', 'tonne']),
        gst: z
          .enum(['included', 'excluded', 'unknown'])
          .describe('"Angle 61, Channel 62, CRCA 67 + GST" means excluded for all three, not only the last one'),
        delivery: z.enum(['delivered', 'ex_godown', 'unknown']),
        payment: z.enum(['cash', 'credit', 'unknown']),
      }),
    ),
    rumours: z.array(
      z.object({
        text: z.string().min(1).describe("The dealer's own words"),
        materials: z.array(z.string()).describe('Leave empty if it is about everything in the message'),
        changePerKg: z.number().nullish().describe('Rupees per kg if a number was given, negative for a fall'),
      }),
    ),
    confirmed: z.boolean().nullish().describe('True only after Suresh confirmed a rate that was held back'),
  }),
  execute(input) {
    const book = readBook()
    const date = dateAgo(input.daysAgo)
    const day = today()
    const saved: Price[] = []
    const held: string[] = []
    const gstFromWords = gstInWords(input.message)

    for (const { rate, per, ...rest } of input.prices) {
      const price: Price = {
        ...rest,
        gst: gstFromWords ?? rest.gst,
        dealer: input.dealer.trim(),
        material: metalName(rest.material, rest.product),
        product: rest.product.trim().toLowerCase(),
        ratePerKg: round(rate / kgIn[per]),
        date,
      }
      const known = currentPrices(price.material, book.prices, day)
      const last =
        known.find((p) => p.product === price.product)?.ratePerKg ??
        known[0]?.ratePerKg ??
        book.quotes.find((q) => q.material === price.material)?.basisRate ??
        null
      const odd = oddJump(price, last)
      if (odd && !input.confirmed) held.push(odd)
      else saved.push(price)
    }

    const same = (a: Price, b: Price) =>
      a.date === b.date && a.material === b.material && a.product === b.product && a.dealer.toLowerCase() === b.dealer.toLowerCase()
    book.prices = [...book.prices.filter((old) => !saved.some((p) => same(old, p))), ...saved]

    const mentioned = [...new Set(input.prices.map((p) => metalName(p.material, p.product)))]
    const rumours = input.rumours.map((r) => ({
      dealer: input.dealer.trim(),
      text: r.text,
      // A loose guess like "kal se badhega" is about everything in the message
      materials: r.materials.length ? r.materials.map((m) => metalName(m)) : mentioned,
      changePerKg: r.changePerKg ?? null,
      date,
    }))
    // A dealer's newer message replaces whatever he was guessing before
    const sameDealer = (name: string) => name.toLowerCase() === input.dealer.trim().toLowerCase()
    book.rumours = [...book.rumours.filter((r) => !sameDealer(r.dealer) || r.date > date), ...rumours]
    writeBook(book)

    const touched = new Set(saved.map((p) => p.material))
    const affected = reportOn(book, live(book).filter((q) => touched.has(q.material)))
    const unused = [...touched].filter((m) => !affected.some((r) => r.quote.material === m))
    return [
      saved.length ? `Saved: ${saved.map((p) => describePrice(p, day)).join(', ')}.` : 'No firm rates were saved.',
      rumours.length ? `Noted as rumour only: ${rumours.map((r) => `"${r.text}"`).join(', ')}.` : '',
      held.length ? `HELD BACK, NOT SAVED. Ask Suresh to confirm: ${held.join(' ')}` : '',
      unused.length ? `No live quote uses ${unused.join(', ')}.` : '',
      affected.length ? 'Tell Suresh what this means in rupees for each quote below.' : '',
      ...affected.map((r) => r.text),
    ]
      .filter(Boolean)
      .join('\n\n')
  },
})
