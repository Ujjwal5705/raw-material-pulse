import { defaultTelegramAuth, telegramChannel } from 'eve/channels/telegram'
import { plain } from '../lib/plain.js'

export default telegramChannel({
  botUsername: process.env.TELEGRAM_BOT_USERNAME,
  // Quotes are private, so the bot answers one chat only
  onMessage(_ctx, message) {
    const chatId = String(message.chat.id)
    if (chatId !== process.env.TELEGRAM_CHAT_ID) {
      console.warn(`Ignored a Telegram message from chat ${chatId}. If that is you, set TELEGRAM_CHAT_ID to it.`)
      return null
    }
    return { auth: defaultTelegramAuth(message) }
  },
  events: {
    async 'content.completed'(event, ctx) {
      if (event.data.phase === 'reply' && event.data.value)
        await ctx.channel.telegram.post(plain(String(event.data.value)))
    },
  },
})
