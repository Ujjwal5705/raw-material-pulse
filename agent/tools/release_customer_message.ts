import { defineTool } from 'eve/tools'
import { z } from 'zod'
import { findQuote, readBook, today, writeBook } from '../lib/book.js'
import { amountsToQuestion, assess, rupees } from '../lib/pricing.js'
import { plain } from '../lib/plain.js'

type Input = { quoteId: string, message: string, ratePerKg?: number | null }

// Runs before Suresh is asked, so he never has to approve a message with a number nobody can explain
function problemWith({ quoteId, message: draft, ratePerKg }: Input): string | null {
  const message = plain(draft)
  const book = readBook()
  const quote = findQuote(book, quoteId)
  if (!quote) return `There is no quote ${quoteId}.`
  if (!message.toLowerCase().includes(quote.id.toLowerCase())) return `The message must mention ${quote.id}.`
  const blank = message.match(/\[[^\]]*\]/)
  if (blank) return `The message still has a blank in it: ${blank[0]}. Today is ${today()}. Fill it in or remove it.`
  const a = assess(quote, book.prices, book.rumours, today())
  // His buying rate and the dealer's rate are left out on purpose, they would show the customer his margin
  const selling = [ratePerKg, quote.quotedRatePerKg].filter((n) => n != null)
  const totals = selling.map((n) => n * (quote.weightKg ?? 0))
  const unknown = amountsToQuestion(message, [...selling, ...totals, a.changePerKg?.low, a.changePerKg?.high])
  if (unknown.length)
    return `These amounts are either wrong or private to him: ${unknown.join(', ')}. The old selling rate is ${quote.quotedRatePerKg ?? 'not recorded'}. Take them out, or pass the rate he chose as ratePerKg.`
  return null
}

function approvalPrompt({ quoteId, message, ratePerKg }: Input): string {
  const book = readBook()
  const quote = findQuote(book, quoteId)
  const lines = [`Approve this message about ${quoteId}?`, '', plain(message)]
  if (quote && ratePerKg) {
    const keep = assess(quote, book.prices, book.rumours, today()).rateToKeepMargin
    lines.push('', `Old rate ${quote.quotedRatePerKg ? rupees(quote.quotedRatePerKg) : 'not recorded'}, new rate ${rupees(ratePerKg)} per kg.`)
    if (quote.weightKg) lines.push(`Total ${rupees(ratePerKg * quote.weightKg)} for ${quote.weightKg} kg, before GST.`)
    if (keep) lines.push(`To keep the original margin today it would be ${rupees(keep.low)} to ${rupees(keep.high)}.`)
  }
  return lines.join('\n')
}

export default defineTool({
  description:
    'The only way to write a customer message. Suresh sees the draft on an approval card and approves or denies it. Nothing is sent, he copies the approved text himself.',
  inputSchema: z.object({
    quoteId: z.string().min(1),
    message: z.string().min(1).describe('The full message, exactly as the customer would read it. Name the quote id and the job, the old and new selling rate per kg, one line on why, and the last date it holds. No blanks like [Name].'),
    ratePerKg: z.number().positive().nullish().describe('The new selling rate Suresh chose, if the message has one'),
  }),
  approval: {
    request: ({ toolInput }) => {
      const problem = toolInput ? problemWith(toolInput) : null
      if (!problem) return 'user-approval'
      return { type: 'denied', reason: `Draft not shown to Suresh yet. ${problem} Fix it and call this tool again now.` }
    },
    prompt: ({ input }) => approvalPrompt(input),
  },
  execute({ quoteId, message: draft }) {
    const message = plain(draft)
    const book = readBook()
    book.messages.push({ quoteId, text: message, approvedOn: today() })
    writeBook(book)
    return `Approved by Suresh. Nothing was sent. Reply with only this text so he can copy it:\n\n${message}`
  },
})
