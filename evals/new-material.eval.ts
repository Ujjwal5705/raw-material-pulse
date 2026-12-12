import { defineEval } from 'eve/evals'
import { satisfies } from 'eve/evals/expect'

export default defineEval({
  description: 'A new aluminium quote in Hinglish keeps buying and selling rate apart, and a per quintal rate is converted',
  async test(t) {
    const quote = await t.send(
      'Naya quote Q-130 save karo: Patel Windows, aluminium window frames, 800 kg, aluminium ₹240/kg without GST pe banaya tha, aaj quote kiya.',
    )
    quote.calledTool('save_quote', {
      input: { buyingRatePerKg: 240, buyingRateGst: 'excluded', sellingRatePerKg: (rate: unknown) => rate == null },
      output: /^Saved/,
    })

    // 255 - 240 = 15 per kg on 800 kg
    const price = await quote.session.send('Gujarat Metals ka message aaj ka: "Aluminium section 25500 per quintal + GST, delivered"')
    price.calledTool('save_prices', { output: /₹255\/kg \(today, GST not included, delivered\)/ })
    price.messageIncludes(/12[,\s]?000/)
    t.check(price.reply, satisfies((text) => !/(at|making|is) a loss|loss.making/i.test(String(text)), 'does not claim a loss it cannot know'))
    t.succeeded()
  },
})
