import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRunner } from './runner.mjs'
import tools from './web/tools.js'
test('exact cents and incorrect rows', () => {
  const result = tools.reconcile('reference,expected,received\na,0.10,0.10\nb,0.30,0.20')
  assert.equal(result.rows[1][3], '-$0.10')
  assert.equal(result.title, '1 to review')
  assert.throws(() => tools.reconcile('reference,expected,received\na,1.598,1.50'))
})
test('all local starters produce usable results', () => {
  for (const [, , q, text] of tools.samples) assert.ok(tools.local(q, text).text)
})
test('SDK runner resumes a session and always closes', async () => {
  let closed = 0
  class Fake {
    client = { start() {}, onRequest() {} }
    async start() {}
    async resumeSession(id) {
      return { run: async () => ({ sessionId: id, finalResponse: 'reply' }) }
    }
    async close() {
      closed++
    }
  }
  const runner = createRunner(mkdtempSync(join(tmpdir(), 'mallee-')), Fake)
  assert.equal((await runner.run('hello', 'thread')).sessionId, 'thread')
  await assert.rejects(runner.run('hello'))
  assert.equal(closed, 2)
})
