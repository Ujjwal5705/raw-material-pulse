import { defineSchedule } from 'eve/schedules'
import telegram from '../channels/telegram.js'
import { readBook } from '../lib/book.js'
import { live, reportOn } from '../lib/reports.js'

export default defineSchedule({
  cron: '30 8 * * 1',
  timezone: 'Asia/Kolkata',
  run({ to, waitUntil, appAuth }) {
    const book = readBook()
    const risky = reportOn(book, live(book)).filter((r) => r.assessment.verdict !== 'small_move')
    const chatId = process.env.TELEGRAM_CHAT_ID
    if (!chatId) {
      const summary = risky.map((r) => r.text).join('\n\n') || 'Every live quote looks fine.'
      console.log(`Weekly quotes at risk (set TELEGRAM_CHAT_ID to get this on Telegram)\n\n${summary}`)
      return
    }
    if (!risky.length) return
    waitUntil(
      to(telegram, { chatId }).send(
        'It is Monday morning. Check all live quotes and send Suresh his weekly summary: which quotes need attention, how many rupees are at stake on each, what is missing, and the one thing to do first.',
        { auth: appAuth },
      ),
    )
  },
})
