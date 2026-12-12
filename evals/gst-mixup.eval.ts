import { defineEval } from 'eve/evals'

export default defineEval({
  description: 'A rate that jumped by about the size of GST is held back and questioned',
  async test(t) {
    const turn = await t.send('Message today from Mahalaxmi Steel: "Angle ₹72 per kg". Save it.')
    t.succeeded()
    t.calledTool('save_prices', { count: 1, output: /HELD BACK/ })
    turn.messageIncludes(/GST/)
  },
})
