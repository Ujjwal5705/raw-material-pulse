import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { findQuote, readBook, today } from '../lib/book.js'
import { live, reportOn } from '../lib/reports.js'

export default defineTool({
  description:
    "Check Suresh's quotes against the latest dealer rates. Gives validity, rupees at stake, missing details and warnings. Leave quoteId empty to check every live quote, most urgent first.",
  inputSchema: z.object({
    quoteId: z.string().nullish().describe('For example Q-118. Leave empty for all live quotes.'),
  }),
  execute({ quoteId }) {
    const book = readBook()
    const date = `Today is ${today()}. If Suresh asked for a customer message, your next step is release_customer_message, not a draft in the chat.\n\n`
    if (!quoteId) return date + (reportOn(book, live(book)).map((r) => r.text).join('\n\n') || 'There are no live quotes.')
    const quote = findQuote(book, quoteId)
    if (!quote) return `There is no quote ${quoteId}. Known quotes: ${book.quotes.map((q) => q.id).join(', ')}.`
    return date + reportOn(book, [quote])[0]!.text
  },
})
