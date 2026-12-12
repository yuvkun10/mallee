const samples = [
  [
    'Reconcile payments',
    'Table2',
    'Reconcile these payments and flag differences.',
    'reference,expected,received\nINV-901,448.50,448.50\nINV-902,1900,1850\nINV-903,350,350\nINV-904,1260.25,1260.25\nINV-905,890,0',
  ],
  [
    'Plan a release',
    'BookOpen',
    'Organise these release notes.',
    'Review iOS accessibility\nTest the payment flow\nFix the offline banner\nPublish release notes',
  ],
  [
    'Summarise notes',
    'FileText',
    'Summarise this brief.',
    'The Melbourne team is testing the new merchant dashboard. Search now supports settlement references. Monday’s release includes faster CSV exports. The team will review feedback on Friday.',
  ],
]
function reconcile(text) {
  const [head, ...lines] = text
    .trim()
    .split(/\r?\n/)
    .filter((s) => s.trim())
  if (!/^reference,\s*expected,\s*received$/i.test(head) || !lines.length)
    throw Error('Use the header reference,expected,received and at least one row.')
  const cents = (v) => {
    if (!/^-?\d{1,9}(\.\d{1,2})?$/.test(v))
      throw Error('Use plain amounts with up to two decimal places.')
    return Math.round(Number(v) * 100)
  }
  const currency = (n) =>
    new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n / 100)
  let total = 0,
    received = 0
  const rows = lines.map((line) => {
    const parts = line.split(',').map((s) => s.trim())
    if (parts.length !== 3 || !parts[0]) throw Error('Each row needs a reference and two amounts.')
    const [id, a, b] = parts
    const target = cents(a),
      paid = cents(b)
    total += target
    received += paid
    return [id, target, paid, paid - target]
  })
  const diff = rows.filter((r) => r[3] !== 0)
  return {
    text: `${rows.length - diff.length} of ${rows.length} payments match. ${currency(received)} received against ${currency(total)} expected.`,
    rows: rows.map(([id, a, b, d]) => [id, currency(a), currency(b), d ? currency(d) : 'Matched']),
    title: diff.length + ' to review',
  }
}
function local(prompt, notes = '') {
  const input = notes || prompt
  if (/^reference,/im.test(input)) return reconcile(input.slice(input.search(/^reference,/im)))
  if (/plan|organise|checklist/i.test(prompt)) {
    const steps = input
      .trim()
      .split(/\n|;|\.\s/)
      .map((t) => t.trim())
      .filter(Boolean)
    return { text: 'Release checklist', steps }
  }
  if (/summari[sz]e|brief|extract/i.test(prompt) && notes) {
    const sentences = notes.match(/[^.!?]+[.!?]?/g) || []
    const words = (s) => s.toLowerCase().match(/\b[a-z]{4,}\b/g) || []
    const counts = words(notes).reduce((o, w) => o.set(w, (o.get(w) || 0) + 1), new Map())
    const score = (s) =>
      words(s).reduce((v, w) => v + counts.get(w), 0) / (1 + Math.sqrt(words(s).length))
    return {
      text:
        'Key sentences\n\n' +
        sentences
          .map((s, i) => ({ s, i }))
          .sort((a, b) => score(b.s) - score(a.s))
          .slice(0, 3)
          .sort((a, b) => a.i - b.i)
          .map(({ s }) => '• ' + s.trim())
          .join('\n\n'),
    }
  }
  if (notes) {
    const terms = prompt.toLowerCase().match(/[a-z0-9]{3,}/g) || []
    const hits = notes
      .split(/\n|(?<=[.!?]) /)
      .filter((s) => terms.some((w) => s.toLowerCase().includes(w)))
    return { text: hits.length ? hits.slice(0, 6).join('\n\n') : 'No matching lines in this file.' }
  }
  return {
    text: 'Local tools can reconcile a CSV, make a checklist or search an attachment. Choose a starter in a new chat, or use DeepSeek Harness in the desktop app for open-ended questions.',
  }
}
if (typeof module !== 'undefined') module.exports = { local, reconcile, samples }
