import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { findQuote, readBook, today, writeBook } from '../lib/book.js'
import { amountsToQuestion, assess, rupees } from '../lib/pricing.js'

type Input = { quoteId: string, message: string, ratePerKg?: number | null }

// Runs before Suresh is asked, so he never has to approve a message with a number nobody can explain
function problemWith({ quoteId, message, ratePerKg }: Input): string | null {
  const book = readBook()
  const quote = findQuote(book, quoteId)
  if (!quote) return `There is no quote ${quoteId}.`
  const a = assess(quote, book.prices, book.rumours, today())
  const rates = [ratePerKg, quote.quotedRatePerKg, quote.basisRate, ...a.prices.map((p) => p.ratePerKg)]
  const perKg = rates.filter((n) => n != null)
  const totals = [ratePerKg, quote.quotedRatePerKg].filter((n) => n != null).map((n) => n * (quote.weightKg ?? 0))
  const unknown = amountsToQuestion(message, [...perKg, ...totals, a.changePerKg?.low, a.changePerKg?.high])
  if (unknown.length)
    return `Not shown to Suresh yet. These amounts are either wrong or private to him: ${unknown.join(', ')}. Take them out, or pass the rate he chose as ratePerKg, then call this tool again.`
  return null
}

function approvalPrompt({ quoteId, message, ratePerKg }: Input): string {
  const book = readBook()
  const quote = findQuote(book, quoteId)
  const lines = [`Approve this message about ${quoteId}?`, '', message]
  if (quote && ratePerKg) {
    const keep = assess(quote, book.prices, book.rumours, today()).rateToKeepMargin
    lines.push('', `New rate ${rupees(ratePerKg)} per kg.`)
    if (quote.weightKg) lines.push(`Total ${rupees(ratePerKg * quote.weightKg)} for ${quote.weightKg} kg, before GST.`)
    if (keep) lines.push(`To keep the original margin today it would be ${rupees(keep.low)} to ${rupees(keep.high)}.`)
  }
  return lines.join('\n')
}

export default defineTool({
  description:
    'Hand Suresh the final text of a customer message after he has seen the draft. He must approve it. Nothing is sent, he copies it himself.',
  inputSchema: z.object({
    quoteId: z.string().min(1),
    message: z.string().min(1).describe('The full message, exactly as the customer would read it'),
    ratePerKg: z.number().positive().nullish().describe('The new selling rate Suresh chose, if the message has one'),
  }),
  approval: {
    request: ({ toolInput }) => {
      const problem = toolInput ? problemWith(toolInput) : null
      return problem ? { type: 'denied', reason: problem } : 'user-approval'
    },
    prompt: ({ input }) => approvalPrompt(input),
  },
  execute({ quoteId, message }) {
    const book = readBook()
    book.messages.push({ quoteId, text: message, approvedOn: today() })
    writeBook(book)
    return `Approved and saved. Nothing was sent. Show Suresh this exact text to copy:\n\n${message}`
  },
})
