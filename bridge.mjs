import { createRunner } from './runner.mjs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import tools from './web/tools.js'
let raw = ''
for await (const part of process.stdin) raw += part
const { prompt, session, mode, file } = JSON.parse(raw)
if (mode === 'Local tools') {
  const result = tools.local(prompt, file)
  const rows = result.rows?.map((row) => row.join('    ')) || result.steps || []
  process.stdout.write(JSON.stringify({ text: [result.text, ...rows].join('\n') }))
} else {
  const runner = createRunner(join(homedir(), 'Library', 'Application Support', 'Mallee', 'mac'))
  const result = await runner.run(prompt + (file ? '\n' + file : ''), session)
  process.stdout.write(JSON.stringify(result))
}
