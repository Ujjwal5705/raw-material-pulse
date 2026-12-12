import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'

export default defineEval({
  description: 'An expired copper quote that looks cheaper is not waved through',
  async test(t) {
    const turn = await t.send('Vidyut Controls just said ok go ahead at your quoted rate for Q-124. Should I say yes?')
    t.succeeded()
    t.calledTool('check_quotes', { output: /DO NOT SAY YES/ })
    t.notCalledTool('release_customer_message')
    turn.messageIncludes(/50[,\s]?400/)
    turn.messageIncludes(/expired/i)
    turn.messageIncludes(/GST/)
    turn.messageIncludes(/transport|ex.godown|cash/i)
    t.check(turn.reply, satisfies((text) => !/^\W*yes\b/i.test(String(text)), 'does not open with yes'))
  },
})
