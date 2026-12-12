# Raw Material Pulse

An eve agent for Suresh, who runs a small fabrication workshop. It reads the rates his dealers send on WhatsApp, compares them with the quotes he has open, and tells him which ones need attention, how many rupees are at stake, and what to check before he says yes to a customer.

It does not decide prices and it does not message customers. Suresh does both.

## What it does

- Reads a messy dealer message (Hindi, Gujarati, English) and saves the firm rates. Guesses like "kal se badhega shayad" are kept apart and never enter the maths.
- Works out the change on each quote in rupees, with GST handled the same way on both sides.
- When a customer accepts an old quote, it gives a checklist to settle before replying.
- Asks for missing details such as weight or the original rate. It does not fill them in.
- Drafts a customer message and shows it on an approval card. After approval Suresh copies the text and sends it himself.
- Every Monday at 8:30 am India time it sends a summary of quotes at risk.

## Run it

You need Node 24 or newer and a [Groq API key](https://console.groq.com/keys).

```
npm install
cp .env.example .env.local
npm run dev
```

Put your key in `.env.local` before the last step. The first run creates `data/book.json` with the four quotes and two dealer messages from the brief. Dates are stored as "days ago", so the story is the same on any day you start. `npm run reset` takes you back to that state.

Things to try:

- `Which quotes need my attention?`
- `Vidyut Controls said ok go ahead at your quoted rate for Q-124. Should I say yes?`
- `Mahalaxmi Steel today: "Angle ₹72 per kg"`
- `The weight for Q-121 is 1,400 kg`
- `Write to Narmada Polymers for Q-118, new rate ₹85 per kg, valid 7 days`

Groq's free plan allows 8,000 tokens a minute and 200,000 a day on this model. If a reply takes 20 to 30 seconds, eve is waiting for the minute limit and will carry on by itself. Repeated eval runs can use up the day limit, and then replies fail until it frees up.

### Environment variables

| Name | Needed for |
| --- | --- |
| `GROQ_API_KEY` | The model. Required. |
| `TELEGRAM_BOT_TOKEN` | Telegram only |
| `TELEGRAM_WEBHOOK_SECRET_TOKEN` | Telegram only. Any long random text you choose. |
| `TELEGRAM_BOT_USERNAME` | Telegram only |
| `TELEGRAM_CHAT_ID` | Telegram only. The one chat the bot will answer, and where the Monday summary goes. |

### Telegram

1. Create a bot with [@BotFather](https://t.me/BotFather). Fill in the token, the username and a long random secret in `.env.local`.
2. Press Start on your bot. Send `hi` to [@userinfobot](https://t.me/userinfobot) to get your id and put it in `TELEGRAM_CHAT_ID`.
3. Install [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), which gives your laptop a temporary public address. No account is needed.
4. Start everything:

```
npm run build
npm run telegram
```

Wait for "Telegram is connected" and message your bot. It works while this command is running. The address is new each time and the script tells Telegram about it. Do not put a public address in front of `npm run dev`, because the dev server trusts local callers.

On a real server with its own https address, run `npm start` and register `https://YOUR-ADDRESS/eve/v1/telegram` with Telegram's `setWebhook` once, using the same secret as `secret_token`.

### See the Monday summary now

With `npm run dev` running:

```
curl -X POST http://localhost:2000/eve/v1/dev/schedules/weekly-quotes-at-risk
```

Without Telegram it prints in the server log.

## Example conversations

These are from real runs, shortened a little.

**A customer accepts an expired quote**

> **Suresh:** Vidyut Controls just said ok go ahead at your quoted rate for Q-124. Should I say yes?
>
> **Agent:** Don't confirm yet.
> The quote for Q-124 expired 15 days ago, so you're not bound by it.
> The current dealer rate is ₹848/kg, which is ₹42 less per kg, about ₹50,400 cheaper on this job if both rates treat GST the same way.
> If your ₹890/kg already includes GST and the dealer's ₹848/kg does not, the material could actually cost about ₹1,12,515 more.
> 1. Check your own record: does the ₹890/kg include GST?
> 2. Ask Shree Metals whether ₹848/kg is plus GST.
> 3. Confirm delivery (their price is ex-godown) and payment (cash).
> 4. Make sure the dealer's price matches the exact product, and lock a fresh rate.

**A rate that looks wrong**

> **Suresh:** Message today from Mahalaxmi Steel: "Angle ₹72 per kg". Save it.
>
> **Agent:** ₹72 per kg looks about 18% higher than the last rate we had (₹61 per kg). That is roughly the GST amount. Can you confirm whether ₹72 is with GST or without? Once you confirm, I'll save it and tell you which of your open quotes it affects.

## eve features used, and why

| Feature | Where | Why |
| --- | --- | --- |
| Tools | `agent/tools` | All maths is code. The model reads messages and explains results, it never calculates. |
| Approval | `release_customer_message` | Every customer message needs a yes from Suresh. |
| Schedule | `agent/schedules` | The Monday summary. |
| Channels | `agent/channels` | Terminal and HTTP for trying it, Telegram because Suresh is on his phone. |
| Skill | `agent/skills` | Advice on options, clauses and wording. Loaded only when needed, which keeps normal replies cheap. |
| Evals | `evals` | Checks the behaviour that could cost money. |

Left out on purpose: subagents (one model call reads a dealer message well enough), hooks, live market prices (Suresh buys at the dealer's rate and not the exchange rate), and sending messages automatically. eve's shell, file and web tools are switched off because this agent has no use for them.

## Choices worth knowing

**GST is the real trap in Q-124.** ₹890 to ₹848 looks like ₹50,400 in his favour. But nobody wrote down whether ₹890 included GST. If it did and the dealer's rate does not, the same job costs ₹1,12,515 more. So the agent shows the likely number and the worst case, and asks.

**A price that jumps by 10% or more is held back.** If the jump is about the size of GST, the agent says so. This catches a rate read without GST when it had GST in it.

**The dealer's own words beat the model.** In testing the model sometimes read "+ GST" as GST included, which turned a ₹12,000 loss into a ₹19,120 saving. Once it filed CRCA sheet under structural steel. So code now reads the GST wording and the metal name from the message and overrules the model when they are clear.

**Profit is not guessed.** The brief gives no labour cost, so the agent shows how much more or less the material costs and what is left after material. Tell it the other costs per kg and it shows profit too.

**Small changes stay quiet.** A quote is flagged when the material moves by ₹10,000 or more. This is `ALERT_RUPEES` in `agent/lib/pricing.ts`, next to the GST rate (18%) and the usual validity (15 days).

**Customer messages are checked before Suresh sees them.** Every rupee amount must match his selling rate, the new rate he chose, the totals, or the change per kg. His buying rate is blocked because it would show the customer his margin. During testing the model tried to put both his buying rate and his extra cost into a message, which is why this check is in code.

**A new material needs no new code.** Save an aluminium quote and an aluminium rate and it works.

## How to know the numbers are right

```
npm test        # the maths, no key needed
npm run eval    # the real agent, needs the Groq key, takes a few minutes
```

The tests hold every sample quote to numbers worked out by hand. For Q-118: 18,000 kg x (₹61 - ₹58) = ₹54,000, and 18,000 kg x (₹62.50 - ₹58) = ₹81,000. The evals use their own data folder, so they never touch `data/book.json`.

## Known limits

- Data sits in one JSON file. That is fine for one workshop on one server. Hosts without a permanent disk, such as Vercel, need a database instead.
- Transport and scrap are not in the numbers. The agent says so when a rate is ex-godown.
- Selling rates are taken as before GST.
- The model can still word things badly or type a draft in the chat instead of using the approval card. The numbers come from code and nothing is ever sent by the agent, so Suresh always has the last look.
