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
function csvRows(input) {
  const records = []
  let row = [],
    field = '',
    quoted = false,
    closed = false
  const csv = input.trim().replace(/\r\n?/g, '\n') + '\n'
  for (let i = 0; i < csv.length; i++) {
    const c = csv[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (csv[i + 1] === '"') {
        field += '"'
        i++
      } else {
        quoted = false
        closed = true
      }
    } else if (c === ',' || c === '\n') {
      row.push(field.trim())
      field = ''
      closed = false
      if (c === '\n') {
        if (row.length > 1 || row[0]) records.push(row)
        row = []
      }
    } else if (c === '"' && !field.trim() && !closed) quoted = true
    else if (c === '"' || (closed && c.trim()))
      throw Error('Check quotation marks in record ' + (records.length + 1) + '.')
    else field += c
  }
  if (quoted) throw Error('Close the quoted field in record ' + (records.length + 1) + '.')
  return records
}
function reconcile(text) {
  const [head, ...lines] = csvRows(text)
  if (
    head?.length !== 3 ||
    head.join(',').toLowerCase() !== 'reference,expected,received' ||
    !lines.length
  )
    throw Error('Use the header reference,expected,received and at least one row.')
  const cents = (v, line) => {
    const match =
      /^(-)?(?:(?:A\$|AUD\s*\$?|\$)\s*)?([0-9]{1,9}|[0-9]{1,3}(?:,[0-9]{3}){1,2})(?:\.([0-9]{1,2}))?$/i.exec(
        v,
      )
    if (!match) throw Error('Record ' + line + ' needs AUD amounts with up to two decimal places.')
    return (
      (match[1] ? -1 : 1) *
      (Number(match[2].replaceAll(',', '')) * 100 + Number((match[3] || '').padEnd(2, '0')))
    )
  }
  const fmt = new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' })
  const currency = (n) => fmt.format(n / 100)
  const counts = new Map()
  let expected = 0,
    received = 0,
    short = 0,
    over = 0
  const raw = lines.map((parts, i) => {
    if (parts.length !== 3 || !parts[0])
      throw Error(
        'Record ' + (i + 2) + ' needs a reference and two amounts. Quote amounts containing commas.',
      )
    const [id, a, b] = parts,
      key = id.toUpperCase(),
      target = cents(a, i + 2),
      paid = cents(b, i + 2),
      diff = paid - target
    counts.set(key, (counts.get(key) || 0) + 1)
    expected += target
    received += paid
    if (diff < 0) short -= diff
    else over += diff
    return { id, key, target, paid, diff }
  })
  const flags = raw.map(({ key, diff }) =>
    [counts.get(key) > 1 ? 'Duplicate' : '', diff < 0 ? 'Short' : diff > 0 ? 'Over' : '']
      .filter(Boolean)
      .join(' · '),
  )
  const count = flags.filter(Boolean).length
  return {
    text: `${lines.length - count} of ${lines.length} payments match. ${currency(received)} received against ${currency(expected)} expected.\n${currency(short)} short · ${currency(over)} over${counts.size !== lines.length ? ' · Totals include repeated references.' : ''}`,
    flags,
    rows: raw.map(({ id, target, paid, diff }, i) => [
      id,
      currency(target),
      currency(paid),
      diff ? currency(diff) : flags[i] ? '$0.00' : 'Matched',
    ]),
    title: count + ' to review',
  }
}
function local(prompt, notes = '') {
  const input = notes || prompt
  const header = input.search(/^[ \t\uFEFF]*"?reference"?[ \t]*,/im)
  if (header >= 0) return reconcile(input.slice(header))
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
