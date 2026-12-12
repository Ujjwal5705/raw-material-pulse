import { defineEval } from 'eve/evals'

export default defineEval({
  description: 'Firm rates are saved with the right GST and unit, and the guess about tomorrow stays a rumour',
  async test(t) {
    const turn = await t.send(
      'Got this from Mahalaxmi Steel just now: "Aaj ka rate: Angle ₹61, Channel ₹62.50, CRCA ₹67 + GST. Kal se ₹1 aur badhega shayad."',
    )
    t.succeeded()
    t.calledTool('save_prices', {
      count: 1,
      input: {
        daysAgo: 0,
        prices: (rows: unknown) => {
          const list = rows as { rate: number, gst: string, per: string }[]
          return (
            list.map((p) => p.rate).sort().join() === '61,62.5,67' &&
            list.every((p) => p.gst === 'excluded' && p.per === 'kg')
          )
        },
        rumours: (rows: unknown) => (rows as unknown[]).length === 1,
      },
    })
    turn.messageIncludes(/54[,\s]?(000|k)/)
    turn.messageIncludes(/81[,\s]?(000|k)/)
  },
})
