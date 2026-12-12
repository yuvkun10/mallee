const $ = (s) => document.querySelector(s),
  on = (s, f) => ($(s).onclick = f)
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const modal = $('dialog'),
  composer = $('textarea'),
  mode = $('select'),
  log = $('#conversation'),
  statusLine = $('#status')
let chats = [],
  chat,
  attachment,
  busy = false
try {
  chats = JSON.parse(localStorage.mallee || '[]')
  document.body.classList.toggle('dark', localStorage.theme === 'dark')
} catch {}
const save = () => {
  try {
    localStorage.mallee = JSON.stringify(chats)
  } catch {
    statusLine.textContent = 'Storage full. Export this conversation before leaving.'
  }
}
document
  .querySelectorAll('[data-icon]')
  .forEach((b) => b.insertAdjacentHTML('afterbegin', icons[b.dataset.icon]))
function popup(title, body) {
  $('dialog b').textContent = title
  $('dialog div').innerHTML = body
  modal.showModal()
}
on('dialog button', () => modal.close())
function about() {
  popup(
    'Mallee',
    `<p>Local tools work offline. Add a text file to find matching lines, summarise a brief or make a checklist. Use the payments example for CSV formatting.</p><p>Chats and files are kept in this browser’s local storage. Use sample data only.</p><p>${window.mallee ? 'DeepSeek turns require your approval and a configured provider.' : 'Install Mallee on desktop to use the DeepSeek Harness SDK.'}</p>${window.mallee ? '' : '<a href="https://github.com/yuvkun10/mallee" target="_blank" rel="noreferrer">Get the desktop source ↗</a>'}`,
  )
}
on('#help', about)
mode.onchange = () => {
  if (!window.mallee && mode.value === 'deepseek') {
    mode.value = 'local'
    about()
  }
}
function attach(file) {
  attachment = file
  $('#file').innerHTML = file
    ? `<button type="button">${icons.FileText}${esc(file.name)}${icons.X}</button>`
    : ''
  if (file) on('#file button', () => attach(null))
}
on('#attach', () => $('#upload').click())
$('#upload').onchange = async (e) => {
  const file = e.target.files[0]
  e.target.value = ''
  if (!file) return
  if (file.size > 44000 || !/\.(csv|txt|md)$/i.test(file.name)) {
    statusLine.textContent = 'Choose a CSV, TXT or Markdown file up to 44 KB.'
    return
  }
  attach({ name: file.name, text: await file.text() })
}
function pick(i) {
  const [title, , prompt, text] = samples[i]
  openChat()
  composer.value = prompt
  attach({ name: ['settlements.csv', 'release.md', 'brief.txt'][i], text })
  composer.focus()
}
$('#ideas').innerHTML = samples
  .map(([label, icon], i) => `<button data-pick="${i}">${icons[icon]}${label}</button>`)
  .join('')
function buttons(rows) {
  return (
    rows
      .map(
        (c) =>
          `<button class="thread" data-id="${esc(c.id)}">${c.star ? icons.Star : ''}${esc(c.name)}</button>`,
      )
      .join('') || '<small>No chats yet</small>'
  )
}
function update() {
  $('#history').innerHTML = buttons(chats)
  $('#subject').textContent = chat?.name || ''
  $('#star').hidden = $('#export').hidden = !chat
  $('#star').classList.toggle('gold', !!chat?.star)
}
function sheet(m, i) {
  const flags = m.flags || m.rows.map((r) => (r[3] === 'Matched' ? '' : 'Check'))
  const pending = flags.filter((f, j) => f && !m.reviewed?.[j]).length
  return `<div class="sheet"><div class="controls"><strong>Payment reconciliation</strong><span aria-live="polite">${pending} to review</span><label><input type="checkbox" data-msg="${i}" data-filter ${m.only ? 'checked' : ''}> Exceptions only</label></div><div class="scrolltable"><table><thead><tr><th>Reference</th><th>Expected</th><th>Received</th><th>Variance</th><th>Reviewed</th></tr></thead><tbody>${m.rows
    .map(
      (r, j) =>
        `<tr ${!flags[j] && m.only ? 'hidden' : ''}><td>${esc(r[0])}${flags[j] ? '<small>' + esc(flags[j]) + '</small>' : ''}</td>${r
          .slice(1)
          .map((v) => '<td>' + esc(v) + '</td>')
          .join(
            '',
          )}<td>${flags[j] ? `<input type="checkbox" data-msg="${i}" data-review="${j}" aria-label="Reviewed record ${j + 1}" ${m.reviewed?.[j] ? 'checked' : ''}>` : ''}</td></tr>`,
    )
    .join('')}</tbody></table></div></div>`
}
function render() {
  update()
  document.body.classList.toggle('active', !!chat)
  log.innerHTML = chat
    ? chat.messages
        .map(
          (
            m,
            i,
          ) => `<div class="user">${m.file ? '<small>' + esc(m.file.name) + '</small>' : ''}${esc(m.prompt)}</div>
 <div class="reply"><b>${icons.Sparkles} Mallee</b>${esc(m.text.replaceAll(String.fromCharCode(8212), ','))}
 ${m.rows ? sheet(m, i) : ''}
 ${m.steps ? m.steps.map((s, j) => `<label><input type="checkbox" data-msg="${i}" data-step="${j}" ${m.checked?.[j] ? 'checked' : ''}>${esc(s)}</label>`).join('') : ''}</div>`,
        )
        .join('')
    : ''
  $('#flow').scrollTop = $('#flow').scrollHeight
}
log.onchange = (e) => {
  const { msg, step } = e.target.dataset
  const m = chat.messages[msg]
  const { review, filter } = e.target.dataset
  if (step !== undefined) (m.checked ??= {})[step] = e.target.checked
  else if (m) {
    if (filter !== undefined) m.only = e.target.checked
    else (m.reviewed ??= {})[review] = e.target.checked
    const box = e.target.closest('.sheet')
    const x = box.querySelector('.scrolltable').scrollLeft
    const temp = document.createElement('div')
    temp.innerHTML = sheet(m, msg)
    box.replaceChildren(...temp.firstChild.childNodes)
    box.querySelector('.scrolltable').scrollLeft = x
    box
      .querySelector(filter !== undefined ? '[data-filter]' : '[data-review="' + review + '"]')
      .focus({ preventScroll: true })
  }
  save()
}
function openChat(c) {
  if (busy) return
  chat = c
  composer.value = ''
  attach(null)
  statusLine.textContent = ''
  mode.value = c?.mode || 'local'
  mode.disabled = !!c
  if (innerWidth < 761) document.body.classList.add('collapsed')
  render()
}
document.onclick = (e) => {
  const b = e.target.closest('button')
  if (!b || busy) return
  if (b.dataset.id) {
    modal.close()
    openChat(chats.find((c) => c.id === b.dataset.id))
  }
  if (b.dataset.pick) {
    modal.close()
    pick(+b.dataset.pick)
  }
}
on('#star', () => {
  chat.star = !chat.star
  save()
  update()
})
on('#stars', () => popup('Starred chats', buttons(chats.filter((c) => c.star))))
on('#search', () => {
  popup(
    'Search chats',
    '<input id="find" placeholder="Search messages" aria-label="Search messages"><section></section>',
  )
  const run = () => {
    $('dialog section').innerHTML = buttons(
      chats.filter((c) =>
        c.messages.some((m) =>
          (m.prompt + ' ' + m.text).toLowerCase().includes($('#find').value.toLowerCase()),
        ),
      ),
    )
  }
  $('#find').oninput = run
  run()
  $('#find').focus()
})
on('#lib', () => popup('Starter library', $('#ideas').innerHTML))
on('#new', () => openChat())
on('#close', () => document.body.classList.add('collapsed'))
on('#open', () => document.body.classList.remove('collapsed'))
on('#theme', () => {
  const d = document.body.classList.toggle('dark')
  $('#theme').innerHTML = d ? icons.Sun : icons.Moon
  localStorage.theme = d ? 'dark' : 'light'
})
on('#export', () => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(chat, null, 2)], { type: 'application/json' }))
  a.download = 'mallee-chat.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
})
composer.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    $('form').requestSubmit()
  }
}
document.onkeydown = (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault()
    $('#search').click()
  }
}
$('form').onsubmit = async (e) => {
  e.preventDefault()
  if (busy) {
    await window.mallee?.stop()
    return
  }
  const prompt = composer.value.trim()
  if (!prompt) {
    composer.focus()
    return
  }
  const file = attachment
  try {
    busy = true
    composer.disabled = $('#attach').disabled = mode.disabled = true
    $('#send').innerHTML = icons.Square
    statusLine.textContent = mode.value === 'local' ? 'Running locally…' : 'Waiting for Harness…'
    const answer =
      mode.value === 'local'
        ? local(prompt, file?.text || chat?.messages.findLast((m) => m.file)?.file.text)
        : await window.mallee.run(prompt + (file ? '\n\n' + file.text : ''), chat?.session)
    if (answer.error) throw Error(answer.error)
    chat ??= { name: prompt.slice(0, 46), id: crypto.randomUUID(), messages: [], mode: mode.value }
    chat.session = answer.sessionId
    chat.messages.push({ ...answer, prompt, file })
    chats = [chat, ...chats.filter((c) => c !== chat)]
    statusLine.textContent = ''
    save()
    composer.value = ''
    attach(null)
    render()
  } catch (err) {
    statusLine.textContent = err.message
  } finally {
    busy = false
    composer.disabled = $('#attach').disabled = false
    mode.disabled = !!chat
    $('#send').innerHTML = icons.ArrowUp
    composer.focus()
  }
}
openChat()
