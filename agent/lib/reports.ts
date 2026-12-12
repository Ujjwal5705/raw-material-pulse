import { today, type Book } from './book.js'
import { assess, describeQuote, type Assessment, type Quote } from './pricing.js'

export type Report = { quote: Quote, assessment: Assessment, text: string }

const order = { costs_more: 0, costs_less: 1, need_info: 2, small_move: 3 }
const size = (a: Assessment) => Math.max(Math.abs(a.impact?.low ?? 0), Math.abs(a.impact?.high ?? 0))

// Biggest trouble first
export function reportOn(book: Book, quotes: Quote[]): Report[] {
  const day = today()
  return quotes
    .map((quote) => {
      const assessment = assess(quote, book.prices, book.rumours, day)
      return { quote, assessment, text: describeQuote(quote, assessment, day) }
    })
    .sort(
      (a, b) =>
        order[a.assessment.verdict] - order[b.assessment.verdict] || size(b.assessment) - size(a.assessment),
    )
}

export const live = (book: Book) => book.quotes.filter((q) => q.status !== 'closed')
