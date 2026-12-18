import assert from 'node:assert/strict'
import test from 'node:test'
import { ask } from '../src/model.ts'

const turn = (question, answer, extra = {}) => ({
  question, result: { answer, sources: [], ...extra },
})

async function request(t, turns) {
  const fetch = t.mock.method(globalThis, 'fetch', async () =>
    new Response(JSON.stringify({ type: 'result', answer: '확인했어요.' }) + '\n'))
  await ask('두 명이면 얼마인가요?', turns, new AbortController().signal, () => {})
  assert.equal(fetch.mock.callCount(), 1)
  return JSON.parse(fetch.mock.calls[0].arguments[1].body)
}

test('recent and older messages use the focused civic request without changing the transcript', async t => {
  const turns = [
    turn('여권 재발급과 계산 문제', '재발급 안내', { contextQuestion: '여권 재발급', sources: [{ title: '여권' }] }),
    turn('온라인도 돼요?', '온라인 신청 안내'),
    turn('수수료랑 소설도 써 줘', '수수료 안내', { contextQuestion: '여권 수수료', sources: [{ title: '수수료' }] }),
  ]
  const before = structuredClone(turns)
  const body = await request(t, turns)
  assert.deepEqual(turns, before)
  assert.equal(body.question, '두 명이면 얼마인가요?')
  assert.deepEqual(body.history, [
    { role: 'user', content: '여권 재발급' },
    { role: 'user', content: '온라인도 돼요?' },
    { role: 'assistant', content: '온라인 신청 안내' },
    { role: 'user', content: '여권 수수료' },
    { role: 'assistant', content: '수수료 안내' },
  ])
  assert.deepEqual(body.topics, ['여권', '수수료'])
})

test('excluded exchanges do not displace civic context or add topics, and keep a pending session', async t => {
  const turns = [
    turn('여권 발급', '나이를 알려 주세요.'),
    ...Array.from({ length: 6 }, () => turn('다른 과제', '민원 안내만 가능해요.', {
      contextQuestion: null, sources: [{ title: '무관한 주제' }], sessionId: 'pending',
    })),
  ]
  const body = await request(t, turns)
  assert.deepEqual(body.history, [
    { role: 'user', content: '여권 발급' },
    { role: 'assistant', content: '나이를 알려 주세요.' },
  ])
  assert.equal(body.topics, undefined)
  assert.equal(body.sessionId, 'pending')
})

test('the sourced turn retained across acknowledgments also uses the focused question', async t => {
  const body = await request(t, [
    turn('졸업증명서와 퀴즈', '증명서 안내', { contextQuestion: '졸업증명서', sources: [{ title: '졸업증명서' }] }),
    turn('고마워', '천만에요.'),
    turn('소설', '민원 안내만 가능해요.', { contextQuestion: null }),
    turn('잠깐만', '네.'),
  ])
  assert.deepEqual(body.history.map(m => m.content), ['졸업증명서', '증명서 안내', '잠깐만', '네.'])
})

test('local resolution and savings are never sent to the answer service', async t => {
  const recent = turn('등본', '발급 방법')
  recent.resolution = { resolved: true, savings: [{ id:'resident', visit:true, paper:false }] }
  const body = await request(t, [recent])
  assert.deepEqual(body, {
    question:'두 명이면 얼마인가요?',
    history:[{role:'user',content:'등본'}, {role:'assistant',content:'발급 방법'}],
  })
})
