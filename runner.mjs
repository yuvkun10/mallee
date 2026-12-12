import { DeepSeekHarness } from '@deepseek-ai/dsh-sdk-client'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export function createRunner(folder, SDK = DeepSeekHarness) {
  const cwd = join(folder, 'workspace'),
    home = join(folder, 'runtime')
  for (const dir of [cwd, home]) mkdirSync(dir, { recursive: true })
  let active
  return {
    async run(prompt, sessionId) {
      if (active) throw Error('Busy')
      if (
        typeof prompt !== 'string' ||
        !prompt.trim() ||
        prompt.length > 60000 ||
        prompt.trimStart().startsWith('/')
      )
        throw Error('Invalid message')
      const runner = (active = new SDK({
        cwd,
        processCwd: cwd,
        dshHome: home,
        approvalRequests: true,
        env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
        requestTimeoutMs: 120000,
      }))
      try {
        runner.client.start()
        runner.client.onRequest(async () => ({ outcome: 'rejected' }))
        await runner.start()
        const session = sessionId ? await runner.resumeSession(sessionId) : runner.session()
        const result = await session.run(prompt)
        if (result.finishReason === 'error' || !result.finalResponse) throw Error('Turn failed')
        return { text: result.finalResponse, sessionId: result.sessionId }
      } finally {
        try {
          await runner.close()
        } finally {
          active = undefined
        }
      }
    },
    stop() {
      return active?.close()
    },
  }
}
