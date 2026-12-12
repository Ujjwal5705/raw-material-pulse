import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Price, Quote, Rumour } from './pricing.js'
import { seedPrices, seedQuotes, seedRumours } from './seed.js'

export type Message = { quoteId: string, text: string, approvedOn: string }
export type Book = { quotes: Quote[], prices: Price[], rumours: Rumour[], messages: Message[] }

// shortcut: one JSON file on local disk, move to a database before running more than one server
const folder = process.env.PULSE_DATA_DIR ?? join(process.cwd(), 'data')
const file = join(folder, 'book.json')

const indiaDate = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
export const today = () => indiaDate(Date.now())
export const dateAgo = (days: number) => indiaDate(Date.now() - days * 86_400_000)

export function readBook(): Book {
  if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8'))
  const book: Book = {
    quotes: seedQuotes.map(({ daysAgo, ...q }) => ({ ...q, quotedOn: dateAgo(daysAgo) })),
    prices: seedPrices.map(({ daysAgo, ...p }) => ({ ...p, date: dateAgo(daysAgo) })),
    rumours: seedRumours.map(({ daysAgo, ...r }) => ({ ...r, date: dateAgo(daysAgo) })),
    messages: [],
  }
  writeBook(book)
  return book
}

// Write to a temp file first so a crash cannot leave half a book behind
export function writeBook(book: Book) {
  mkdirSync(folder, { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(book, null, 2))
  renameSync(`${file}.tmp`, file)
}

export const findQuote = (book: Book, id: string) =>
  book.quotes.find((q) => q.id.toLowerCase() === id.trim().toLowerCase())
