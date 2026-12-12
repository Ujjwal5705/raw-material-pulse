import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { findQuote, readBook } from '../lib/book.js'
import { live, reportOn } from '../lib/reports.js'

export default defineTool({
  description:
    "Check Suresh's quotes against the latest dealer rates. Gives validity, rupees at stake, missing details and warnings. Leave quoteId empty to check every live quote, most urgent first.",
  inputSchema: z.object({
    quoteId: z.string().nullish().describe('For example Q-118. Leave empty for all live quotes.'),
  }),
  execute({ quoteId }) {
    const book = readBook()
    if (!quoteId) return reportOn(book, live(book)).map((r) => r.text).join('\n\n') || 'There are no live quotes.'
    const quote = findQuote(book, quoteId)
    if (!quote) return `There is no quote ${quoteId}. Known quotes: ${book.quotes.map((q) => q.id).join(', ')}.`
    return reportOn(book, [quote])[0]!.text
  },
})
