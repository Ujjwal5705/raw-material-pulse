import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { findQuote, readBook, today } from '../lib/book.js'
import { beforeYes } from '../lib/pricing.js'
import { live, reportOn } from '../lib/reports.js'

export default defineTool({
  description:
    "Check Suresh's quotes against the latest dealer rates. Gives validity, rupees at stake, missing details and warnings. Leave quoteId empty to check every live quote, most urgent first.",
  inputSchema: z.object({
    quoteId: z.string().nullish().describe('For example Q-118. Leave empty for all live quotes.'),
    customerAccepted: z.boolean().describe('True when the customer said yes and Suresh is deciding what to reply, otherwise false'),
  }),
  execute({ quoteId, customerAccepted }) {
    const book = readBook()
    const date = `Today is ${today()}. If Suresh asked for a customer message, your next step is release_customer_message, not a draft in the chat.\n\n`
    if (!quoteId) return date + (reportOn(book, live(book)).map((r) => r.text).join('\n\n') || 'There are no live quotes.')
    const quote = findQuote(book, quoteId)
    if (!quote) return `There is no quote ${quoteId}. Known quotes: ${book.quotes.map((q) => q.id).join(', ')}.`
    const [report] = reportOn(book, [quote])
    if (!customerAccepted) return date + report!.text
    const checks = beforeYes(quote, report!.assessment, today())
    return `${date}${report!.text}\n\nDO NOT CONFIRM YET. ${report!.assessment.worstImpact === null ? '' : 'Tell him both rupee figures, the likely one and the one if GST was included. '}Suresh should settle these first:\n${checks.map((c) => `- ${c}`).join('\n')}`
  },
})
