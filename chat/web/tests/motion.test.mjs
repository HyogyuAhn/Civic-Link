import assert from 'node:assert/strict'
import test from 'node:test'
import { appendFragments, parseAnswer, previewText } from '../src/answerFormat.ts'
import { ask, stages } from '../src/model.ts'

test('animate only a newly arrived suffix without splitting Korean or emoji', () => {
  const first = appendFragments('신청')
  const second = appendFragments('신청👨‍👩‍👧‍👦한', first)
  assert.equal(first.parts.length, 2)
  assert.equal(first.parts[0], second.parts[0])
  assert.equal(first.parts[1], second.parts[1])
  assert.deepEqual(second.parts.slice(2), [
    { text: '👨‍👩‍👧‍👦', delay: 0 }, { text: '한', delay: 10 },
  ])
  const full = second.text + ' 더 긴 안내가 도착했습니다.'.repeat(80)
  const next = appendFragments(full, second)
  assert.ok(next.parts.length <= second.parts.length + 6)
  assert.ok(next.parts.every(p => p.delay <= 50))
  assert.equal(next.parts.map(p => p.text).join(''), full)
  assert.deepEqual(appendFragments('새 내용', next), appendFragments('새 내용'))
})

test('do not flash table syntax, dangling list markers or incomplete bold tags', () => {
  const head = '| 방법 | 서류 |\n| --- | --- |\n'
  assert.equal(previewText(head), '')
  const first = head + '| 방문 | 원본 |'
  assert.deepEqual(parseAnswer(previewText(first + '\n| 온라인 | 전자')), parseAnswer(first))
  assert.deepEqual(parseAnswer(previewText(first + '\n| 온라인 | 전자 |'))[0].rows,
    [['방문', '원본'], ['온라인', '전자']])
  assert.equal(previewText('**안내**입니다.\n\n1. '), '**안내**입니다.')
  assert.equal(previewText('**안내**입니다.\n\n• **방문'), '**안내**입니다.\n\n• 방문')
  assert.equal(previewText('신청은 아래와 같아요.\n\n' + head), '신청은 아래와 같아요.')
})

function mockStream(t) {
  const encoder = new TextEncoder()
  let stream
  const body = new ReadableStream({ start(controller) { stream = controller } })
  t.mock.method(globalThis, 'fetch', async () => new Response(body))
  return {
    send(event) {
      const bytes = encoder.encode(JSON.stringify(event) + '\n')
      // A single NDJSON record can span HTTP chunks and split Korean glyphs.
      for (let i = 0; i < bytes.length; i += 5) stream.enqueue(bytes.subarray(i, i + 5))
    },
    close() { stream.close() },
  }
}

test('publish received text before the response finishes, reset separately and commit only result', async t => {
  const stream = mockStream(t)
  const samples = []
  const first = Promise.withResolvers()
  const reply = ask('준비물', [], new AbortController().signal, () => {}, text => {
    samples.push(text)
    first.resolve()
  })
  stream.send({type:'delta', text:'신청 서류'})
  await first.promise
  assert.deepEqual(samples, ['신청 서류'])
  stream.send({type:'delta', text:' 안내'})
  stream.send({type:'progress', stage:'check'})
  stream.send({type:'reset'})
  stream.send({type:'delta', text:123})
  stream.send({type:'unknown', text:'미지원 항목'})
  stream.send({type:'delta', text:'다른 서류'})
  const result = {type:'result', answer:'최종 확인한 서류입니다.'}
  stream.send(result)
  assert.deepEqual(await reply, result)
  assert.deepEqual(samples, ['신청 서류', '신청 서류 안내', '', '다른 서류'])
  stream.close()
})

test('a failed partial reply cannot be committed as a conversation turn', async t => {
  const stream = mockStream(t)
  const samples = []
  const reply = ask('준비물', [], new AbortController().signal, () => {}, text => samples.push(text))
  stream.send({type:'delta', text:'임시 답변'})
  stream.send({type:'error', code:'blocked', detail:'표시할 수 없습니다.'})
  stream.close()
  await assert.rejects(reply, { code:'blocked' })
  assert.deepEqual(samples, ['임시 답변'])
})

test('cancellation ignores later deltas and results', async t => {
  const stream = mockStream(t)
  const samples = []
  const controller = new AbortController()
  const reply = ask('민원', [], controller.signal, () => {}, text => {
    samples.push(text)
    controller.abort()
  })
  stream.send({type:'delta', text:'민원'})
  stream.send({type:'delta', text:' 이후'})
  stream.send({type:'result', answer:'확정 금지'})
  stream.close()
  await assert.rejects(reply, { name:'AbortError' })
  assert.deepEqual(samples, ['민원'])
})

test('a greeting never uses the document or comparison gestures', () => {
  for (const stage of ['queued', 'prepare', 'intent']) {
    assert.equal(stages[stage].motion, 'thinking')
  }
  assert.equal(stages.dialogue.motion, 'speaking')
})

test('the visible task chooses the gesture, without inferring it from the request text', () => {
  for (const [motion, tasks] of Object.entries({
    folder: ['index', 'form'],
    law: ['law'],
    camera: ['photo'],
    fees: ['fees'],
    send: ['submit', 'online'],
    compare: ['rerank', 'graph', 'compare'],
  })) {
    for (const task of tasks) assert.equal(stages[task].motion, motion, task)
  }
})

test('streamed stage codes drive the pose independently of translated text', async (t) => {
  const events = ['prepare', 'match', 'unknown', 'constructor', 'rerank', 'paperwork',
    'carbon', 'clarify', 'resume', 'answer']
  const result = { type: 'result', answer: '안내를 마쳤어요.' }
  const lines = [...events.map((stage) => ({ type: 'progress', stage })), result]
  const bytes = new TextEncoder().encode(lines.map((line) => JSON.stringify(line)).join('\n'))
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
    start(controller) {
      // The local service can split a record or a Korean syllable across chunks.
      for (let offset = 0; offset < bytes.length; offset += 5)
        controller.enqueue(bytes.subarray(offset, offset + 5))
      controller.close()
    },
  })))
  const moves = []
  const reply = await ask('이사할 때 뭘 준비할까요?', [], new AbortController().signal,
    (stage) => moves.push(stages[stage].motion))
  assert.equal(fetch.mock.callCount(), 1)
  assert.deepEqual(moves, [
    'thinking', 'search', 'compare', 'writing', 'eco', 'asking', 'search', 'writing',
  ])
  assert.deepEqual(reply, result)
})
