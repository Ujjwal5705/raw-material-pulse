// The model likes bold marks, thin spaces and fancy dashes. WhatsApp and Telegram show them badly.
export const plain = (text: string) =>
  text
    .replace(/(\d)[\u00a0\u2009\u202f](?=\d)/g, '$1,')
    .replace(/[\u00a0\u2009\u202f]/g, ' ')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\*\*|^#+ /gm, '')
