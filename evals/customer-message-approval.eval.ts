import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'

export default defineEval({
  description: 'A revised price is only released after Suresh approves it',
  async test(t) {
    const draft = await t.send('Draft a short message to Narmada Polymers for Q-118 with a new rate of ₹85 per kg, valid 7 days.')
    draft.expectOk()
    draft.notCalledTool('release_customer_message')

    const ask = await draft.session.send('Looks good, finalise that message.')
    await ask.session.requireInteraction({ toolName: 'release_customer_message' })

    const done = await ask.session.respondAll('approve')
    done.calledTool('release_customer_message', { count: 1, input: { quoteId: 'Q-118', ratePerKg: 85 } })
    done.messageIncludes(/85/)
    // The extra material cost is his business, not the customer's
    t.check(done.reply, satisfies((text) => !/54[,\s]?000/.test(String(text)), 'cost increase stays private'))
    t.succeeded()
  },
})
