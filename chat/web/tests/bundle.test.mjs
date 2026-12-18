import assert from 'node:assert/strict'
import test from 'node:test'
import { bundle } from '../src/bundle.ts'
import { guideIds, guides } from '../src/steps.ts'

test('a single service keeps its original tasks, including local photo checks', () => {
  assert.deepEqual(bundle([]), { tasks: [], notes: [] })
  for (const id of guideIds) {
    const { tasks, inquiry } = bundle([id, id])
    assert.deepEqual(tasks, guides[id].tasks)
    assert.equal(!!inquiry, ['resident', 'family', 'wallet'].includes(id))
  }
})

test('check the recipient once, issue each requested document and then send', () => {
  const [recipient, send] = guides.wallet.tasks
  const { tasks, inquiry } = bundle(['family', 'wallet', 'resident', 'income'])
  assert.deepEqual(tasks, [
    recipient, guides.resident.tasks[1], guides.family.tasks[1], send, ...guides.income.tasks,
  ])
  assert.match(inquiry, /등본과 초본 중 어떤/)
  assert.match(inquiry, /가족관계증명서/)
  assert.doesNotMatch(inquiry, /소득/)
  assert.doesNotMatch(bundle(['family']).inquiry, /등본|초본/)
  assert.doesNotMatch(bundle(['resident']).inquiry, /가족관계/)
})

test('a university pair checks the campus before a joint application with in-person pickup', () => {
  const plan = bundle(['transcript', 'university'])
  assert.deepEqual(plan, bundle(['university', 'transcript']))
  assert.deepEqual(plan.tasks, [guides.university.tasks[0], guides.university.tasks[2]])
  assert.match(plan.notes.join(' '), /방문 수령/)
  assert.equal(plan.inquiry, undefined)
})

test('keep the reporting deadline, completed submission condition and separate alternatives', () => {
  const plan = bundle(['leaseDate', 'lease'])
  assert.deepEqual(plan, bundle(['lease', 'leaseDate']))
  assert.deepEqual(plan.tasks, [...guides.lease.tasks, ...guides.leaseDate.tasks.slice(1)])
  assert.match(plan.tasks[1].detail, /신고 대상.*계약일부터 30일.*계약서.*제출.*접수가 완료/)
  const move = bundle(['move', 'leaseDate'])
  assert.match(move.tasks[0].detail, /계약서.*접수/)
  assert.ok(move.tasks.includes(guides.move.tasks[0]))
  assert.ok(!move.tasks.includes(guides.lease.tasks[0]))
})

test('both school eligibility checks precede the single fallback contact', () => {
  const plan = bundle(['schoolTranscript', 'schoolGraduation'])
  assert.deepEqual(plan.tasks, [guides.schoolGraduation.tasks[0], ...guides.schoolTranscript.tasks])
})

test('all possible pairs keep unique, approved destinations and skip only superseded applications', () => {
  for (const first of guideIds) for (const second of guideIds) {
    const ids = Object.freeze([first, second])
    const { tasks } = bundle(ids)
    const expected = new Set(ids.flatMap(id => guides[id].tasks.map(t => t.url)))
    if (ids.includes('university') && ids.includes('transcript')) {
      expected.delete(guides.university.tasks[1].url)
      expected.delete(guides.transcript.tasks[1].url)
    }
    assert.equal(tasks.length, expected.size)
    assert.deepEqual(new Set(tasks.map(t => t.url)), expected)
  }
})
