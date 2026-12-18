import assert from 'node:assert/strict'
import test from 'node:test'
import { linkedPlan, planSteps, recentPlan, searchPlans } from '../src/eco.ts'
import { guides, guideIds } from '../src/steps.ts'

test('carbon, former menu name, moving and digital submission find usable entry points', () => {
  for (const name of ['탄소 중립','탄소중립 도우미','방문 전 확인']) {
    assert.deepEqual(searchPlans(name).ids, guideIds)
    assert.equal(searchPlans(name).presets.length, 3)
  }
  assert.equal(searchPlans('이사').presets[0].ids.includes('move'), true)
  assert.ok(searchPlans('탄소중립 등본').ids.includes('resident'))
  assert.equal(searchPlans('해당없음').presets.length, 0)
})

test('a paper-only request keeps unrelated services without suggesting electronic submission', () => {
  const ids = ['resident', 'family', 'income']
  const route = planSteps(ids, 'paper', false)
  assert.equal(route.tasks.length, 3)
  assert.equal(route.tasks[2], guides.income.tasks[0])
  for (const t of route.tasks) assert.doesNotMatch(t.detail, /전자문서지갑/)
  const reset = planSteps(ids, 'digital', false)
  assert.ok(reset.tasks.includes(guides.wallet.tasks[1]))
  assert.ok(!reset.tasks.includes(guides.wallet.tasks[0]))
  assert.match(reset.tasks[0].detail, /전자문서지갑/)
})

test('reported lease only removes separate date application steps when explicitly confirmed', () => {
  const ids = ['leaseDate', 'move']
  const unknown = planSteps(ids, 'unknown', false)
  const confirmed = planSteps(ids, 'unknown', true)
  assert.ok(unknown.tasks.includes(guides.leaseDate.tasks[1]))
  assert.equal(confirmed.tasks[0].url, guides.leaseDate.tasks[0].url)
  assert.match(confirmed.tasks[0].label, /처리 결과/)
  assert.deepEqual(confirmed.tasks.slice(1), guides.move.tasks)
  assert.ok(!planSteps(['move'], 'unknown', true).hasDate)
})

test('reopen only the latest model-selected bundle and never combine stale citations', () => {
  const turn = (ids, status='responded') => ({question:'', result: {status,
    sources: [{url:guides.family.tasks[1].url}], suggestion:{guides:ids}}})
  const plan = turn(['university','transcript'])
  assert.deepEqual(recentPlan([plan]).ids, ['university','transcript'])
  assert.equal(recentPlan([plan,turn(['family'])]), undefined)
  assert.equal(recentPlan([turn(['resident','family'],'waiting_for_user')]), undefined)
  assert.equal(recentPlan([turn(['resident','constructor'])]), undefined)
})

test('two related official sources open a joint route, not just the first service', () => {
  const recommend = (urls, question='') => linkedPlan({status:'responded', sources:urls.map(url=>({url}))}, question)?.ids
  const pair = ['university','transcript']
  assert.deepEqual(recommend(pair.map(k=>guides[k].tasks[1].url)), pair)
  assert.deepEqual(recommend([guides.university.tasks[2].url]), pair)
  assert.deepEqual(recommend([guides.oldRegister.tasks[0].url], '제적등본'), ['oldRegister'])
  assert.equal(recommend([guides.family.tasks[1].url], '혼인관계증명서'), undefined)
  assert.deepEqual(recommend([guides.employment.tasks[1].url]), ['employment'])
  assert.equal(recommend(['https://example.org/anything']), undefined)
})

test('a shared electronic issuance source covers a joint request but never an unrelated register', () => {
  const reply = {status:'responded', sources:[{url:guides.wallet.tasks[1].url}]}
  const pair = linkedPlan(reply, '등본이랑 가족관계증명서를 출력하지 않고 회사에 제출하려면?')
  assert.deepEqual(pair.ids, ['resident','family'])
  for (const question of ['등본 말고 가족관계증명서를 내고 싶어요', '제적등본과 가족관계증명서는?', '토지대장 등본, 가족관계증명서']) {
    assert.ok(!linkedPlan(reply, question).ids.includes('resident'))
  }
})
