import { createRunner } from './runner.mjs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import tools from './web/tools.js'
let raw = ''
for await (const part of process.stdin) raw += part
const { prompt, session, mode, file } = JSON.parse(raw)
if (mode === 'Local tools') {
  try {
    const { text, steps = [], rows, flags } = tools.local(prompt, file)
    process.stdout.write(JSON.stringify({ text: [text, ...steps].join('\n'), rows, flags }))
  } catch (error) {
    process.stdout.write(JSON.stringify({ text: error.message }))
  }
} else {
  const runner = createRunner(join(homedir(), 'Library', 'Application Support', 'Mallee', 'mac'))
  const result = await runner.run(prompt + (file ? '\n' + file : ''), session)
  process.stdout.write(JSON.stringify(result))
}
