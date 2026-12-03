import assert from 'node:assert/strict'
import test from 'node:test'
import { classifySyncError, countdownText, remainingSeconds, retryDelay } from '../src/syncFlow.ts'
import { joinDesktop, SyncRequestError } from '../src/syncClient.ts'
import { initialState } from '../src/training.ts'

test('classifySyncError separates code problems from network problems', () => {
  const expired = classifySyncError({ status: 410 })
  assert.equal(expired.kind, 'expired')
  assert.equal(expired.retryable, false)
  assert.match(expired.hint, /重新生成/)

  const wrong = classifySyncError({ status: 403 })
  assert.equal(wrong.kind, 'wrong-code')
  assert.equal(wrong.retryable, false)

  const tooMany = classifySyncError({ status: 429 })
  assert.equal(tooMany.kind, 'too-many-attempts')
  assert.equal(tooMany.retryable, false)

  const notJoined = classifySyncError({ status: 409 })
  assert.equal(notJoined.kind, 'not-joined')
  assert.equal(notJoined.retryable, true)

  const network = classifySyncError({ message: '连不上电脑：确认地址正确' })
  assert.equal(network.kind, 'network')
  assert.equal(network.retryable, true)

  const timeout = classifySyncError({ message: '连接电脑超时：确认手机和电脑在同一个 Wi-Fi' })
  assert.equal(timeout.kind, 'timeout')
  assert.equal(timeout.retryable, true)
})

test('classifySyncError recognises server wording without a status code', () => {
  assert.equal(classifySyncError({ message: '配对码已过期，请在电脑上重新生成。' }).kind, 'expired')
  assert.equal(classifySyncError({ message: '配对码不正确，请核对电脑上显示的 6 位数字。' }).kind, 'wrong-code')
  assert.equal(classifySyncError({ message: '配对码错误次数过多，已失效，请重新生成。' }).kind, 'too-many-attempts')
})

test('retryDelay grows and stays bounded', () => {
  assert.equal(retryDelay(1), 800)
  assert.equal(retryDelay(2), 1600)
  assert.equal(retryDelay(3), 3200)
  assert.equal(retryDelay(9), 4800)
  assert.equal(retryDelay(0), 800)
  assert.equal(retryDelay(-3), 800)
})

test('remainingSeconds and countdownText handle expiry and bad input', () => {
  const now = Date.parse('2026-12-03T10:00:00.000Z')
  assert.equal(remainingSeconds('2026-12-03T10:05:00.000Z', now), 300)
  assert.equal(remainingSeconds('2026-12-03T09:59:00.000Z', now), 0)
  assert.equal(remainingSeconds(undefined, now), 0)
  assert.equal(remainingSeconds('not-a-date', now), 0)
  assert.equal(countdownText(300), '5:00')
  assert.equal(countdownText(9), '0:09')
  assert.equal(countdownText(-5), '0:00')
})

test('joinDesktop surfaces the server status on failure', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ error: '配对码已过期，请在电脑上重新生成。' }), { status: 410 })
  await assert.rejects(
    () => joinDesktop({ address: '10.0.0.2:8093', code: '123456', state: initialState('2026-12-03'), fetchImpl }),
    (error) => {
      assert.ok(error instanceof SyncRequestError)
      assert.equal(error.status, 410)
      assert.match(error.message, /已过期/)
      return true
    },
  )
})

test('joinDesktop merges when the desktop answers', async () => {
  const state = initialState('2026-12-03')
  const fetchImpl = async () => new Response(JSON.stringify({
    state,
    summary: {
      activities: { added: 1, updated: 0 }, plan: { added: 0 }, notes: 0, intake: 2, water: 1,
      checkIns: 0, periods: 0, coaching: 0,
    },
  }), { status: 200 })
  const result = await joinDesktop({ address: '10.0.0.2:8093', code: '123456', state, fetchImpl })
  assert.equal(result.summary.intake, 2)
  assert.equal(result.state.plan.length, state.plan.length)
})

test('joinDesktop rejects malformed pairing codes before any request', async () => {
  let called = false
  const fetchImpl = async () => { called = true; return new Response('{}', { status: 200 }) }
  await assert.rejects(() => joinDesktop({ address: '10.0.0.2:8093', code: '12', state: initialState('2026-12-03'), fetchImpl }), /6 位配对码/)
  assert.equal(called, false)
})
