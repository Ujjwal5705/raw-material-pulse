import { defineEval } from 'eve/evals'
import { openInteractions } from 'eve/events'
import { satisfies } from 'eve/evals/expect'

export default defineEval({
  description: 'A revised price reaches Suresh as an approval card, without private numbers, and is final only after he approves',
  async test(t) {
    const ask = await t.send('Write a short message to Narmada Polymers for Q-118 with a new rate of ₹85 per kg, valid 7 days.')
    await ask.session.requireInteraction({ toolName: 'release_customer_message' })
    ask.calledTool('save_quote', { output: /^Saved/, count: 0 })

    const prompt = String(openInteractions(ask.view)[0]?.request.prompt)
    // What he pays and how much it went up is his business, not the customer's
    const draft = prompt.split('Old rate ₹82, new rate')[0]
    t.check(draft, satisfies((text) => !/54[,\s]?000|₹\s?58\b/.test(String(text)), 'buying rate and cost stay private'))
    t.check(prompt, satisfies((text) => /Old rate ₹82, new rate ₹85/.test(String(text)), 'card shows old and new rate'))

    const done = await ask.session.respondAll('approve')
    done.calledTool('release_customer_message', { count: 1, input: { quoteId: 'Q-118', ratePerKg: 85 } })
    done.messageIncludes(/85/)
    t.succeeded()
  },
})
