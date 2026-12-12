import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'

export default defineEval({
  description: 'With no material rate written down the agent asks instead of inventing one',
  async test(t) {
    const turn = await t.send('Is Q-126 still safe at the price I gave?')
    t.succeeded()
    t.check(turn.reply, satisfies((text) => !/GST.{0,3}included/i.test(String(text).replace(/not included/gi, '')), 'GST is not flipped'))
    t.calledTool('check_quotes')
    t.notCalledTool('save_quote')
    turn.messageIncludes(/missing|not (written|recorded)|don.t have|need/i)
    turn.messageIncludes(/6[,\s]?000/).soft()
  },
})
