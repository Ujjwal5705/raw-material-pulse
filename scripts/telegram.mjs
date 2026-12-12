// Starts the production server, opens a temporary public address and points the Telegram bot at it.
// Run "npm run build" first. Needs cloudflared. Stop everything with Ctrl+C.
import { spawn } from 'node:child_process'
import { Resolver } from 'node:dns/promises'

const port = 3000
const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET_TOKEN: secret, TELEGRAM_CHAT_ID: chat } = process.env
if (!token || !secret || !chat) {
  console.error('Fill in TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET_TOKEN and TELEGRAM_CHAT_ID in .env.local first.')
  process.exit(1)
}

const server = spawn(process.execPath, ['node_modules/eve/bin/eve.js', 'start', '--port', String(port)], { stdio: 'inherit' })
const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`])

function stop(reason) {
  if (reason) console.error(reason)
  server.kill()
  tunnel.kill()
  process.exit(reason ? 1 : 0)
}
process.on('SIGINT', () => stop())
process.on('SIGTERM', () => stop())
server.on('exit', () => stop('The server stopped. Is port 3000 busy, or is the build missing?'))
tunnel.on('error', () => stop('Could not start cloudflared. Is it installed? Open a new terminal after installing it.'))
tunnel.on('exit', () => stop('The tunnel closed. Run the command again to reconnect.'))

async function connect(address) {
  // Looking up a fresh address too early makes "not found" stick for minutes, also on Telegram's side.
  // So wait first, look it up here, and hand Telegram the IP.
  const dns = new Resolver()
  dns.setServers(['1.1.1.1'])
  for (let attempt = 1; attempt <= 10; attempt++) {
    await new Promise((done) => setTimeout(done, 8000))
    const [ip] = await dns.resolve4(new URL(address).hostname).catch(() => [])
    if (!ip) {
      console.log('The public address is not ready yet, trying again')
      continue
    }
    const answer = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        url: `${address}/eve/v1/telegram`,
        ip_address: ip,
        secret_token: secret,
        allowed_updates: ['message', 'callback_query'],
      }),
    }).then((r) => r.json(), () => ({ description: 'no internet connection' }))
    if (answer.ok) return console.log('Telegram is connected. Send your bot a message.')
    console.log(`Not connected yet (${answer.description}), trying again`)
  }
  stop('Telegram could not be connected.')
}

let log = ''
let found = false
tunnel.stderr.on('data', (data) => {
  if (found) return
  log += data
  const address = log.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0]
  if (!address) return
  found = true
  connect(address)
})
