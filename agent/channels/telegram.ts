import { defaultTelegramAuth, telegramChannel } from 'eve/channels/telegram'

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
})
