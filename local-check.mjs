// One isolated test turn. No provider account, real DeepSeek Harness, local text model.
// The bridge only translates text. It deliberately does not forward any tools.
import { createServer } from 'node:http'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { DeepSeekHarness } from '@deepseek-ai/dsh-sdk-client'

const cwd = await mkdtemp(join(tmpdir(), 'mallee-check-'))
const server = createServer(async (req, res) => {
  try {
    if (req.method !== 'POST' || !req.url.startsWith('/v1/messages')) {
      res.writeHead(404).end()
      return
    }
    let raw = ''
    for await (const buf of req) raw += buf
    const last = JSON.parse(raw).messages.at(-1).content
    const content =
      typeof last === 'string'
        ? last
        : last
            .filter((b) => b.type === 'text')
            .map((b) => b.text)
            .join(' ')
    const response = await fetch('http://127.0.0.1:4785/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'default_model',
        messages: [{ role: 'user', content }],
        temperature: 0,
        max_tokens: 64,
      }),
    })
    if (!response.ok) throw Error('MLX HTTP ' + response.status)
    const text = (await response.json()).choices[0].message.content
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    const emit = (type, data) =>
      res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
    emit('message_start', {
      message: {
        id: 'local',
        type: 'message',
        role: 'assistant',
        model: 'local',
        content: [],
        stop_reason: null,
        usage: { input_tokens: 0, output_tokens: 0 },
      },
    })
    emit('content_block_start', { index: 0, content_block: { type: 'text', text: '' } })
    emit('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })
    emit('content_block_stop', { index: 0 })
    emit('message_delta', {
      delta: { stop_reason: 'end_turn', stop_sequence: null },
      usage: { output_tokens: 1 },
    })
    emit('message_stop', {})
    res.end()
  } catch (e) {
    console.error(e.message)
    res.writeHead(502).end()
  }
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const harness = new DeepSeekHarness({
  cwd,
  processCwd: cwd,
  dshHome: cwd,
  env: {
    HOME: cwd,
    PATH: process.env.PATH,
    DEEPSEEK_BASE_URL: 'http://127.0.0.1:' + server.address().port + '/v1',
    DEEPSEEK_API_KEY: 'local-only-placeholder',
  },
  approvalRequests: true,
  requestTimeoutMs: 30000,
})
try {
  harness.client.start()
  harness.client.onRequest(async () => ({ outcome: 'rejected' }))
  const result = await harness.run('Say hello to Melbourne in five words.')
  if (!result.finalResponse || result.finishReason === 'error')
    throw Error('Local turn failed: ' + result.finishReason)
  console.log(result.finalResponse)
} finally {
  server.close()
  await harness.close()
}
