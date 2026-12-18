import assert from 'node:assert/strict'
import test from 'node:test'
import { activityForUrl, impactFor, canResolve, nextActivity, savingsFor, summaryFor } from '../src/impact.ts'
import { guides, guideIds, relatedGuides } from '../src/steps.ts'

test('a blank panel has no invented activity and an eligible route counts only once', () => {
  const empty = { visits: 0, papers: 0, merged: 0, rows: [] }
  assert.deepEqual(impactFor([]), empty)
  assert.deepEqual(impactFor(['__proto__', 'missing', 'constructor', ['resident']]), empty)
  const ids = Object.freeze(['resident', 'family', 'resident'])
  const { visits, papers, merged, rows } = impactFor(ids)
  assert.deepEqual([visits, papers, merged], [2, 2, 2])
  assert.deepEqual(rows.map(row => row.id), ['resident', 'family'])
  for (const row of rows) {
    assert.equal(row.name, guides[row.id].name)
    assert.match(row.condition, /제출처.*전자증명서/)
    assert.ok(row.visit && row.paper)
  }
  assert.equal(impactFor([...ids, 'wallet']).merged, 2)
  assert.equal(impactFor(['resident', 'resident']).merged, 0)
})

test('a pickup, photo check or general information page cannot become a remote visit', () => {
  const campus = impactFor(['university', 'transcript'])
  assert.deepEqual(campus, { visits: 0, papers: 0, merged: 2, rows: [] })
  for (const id of ['university', 'transcript', 'first', 'minor', 'passport', 'wallet', 'lease', 'mail']) {
    assert.equal(impactFor([id]).visits, 0)
    for (const task of guides[id].tasks) assert.equal(activityForUrl(task.url), undefined)
  }
  const [photo, apply, status] = guides.renew.tasks
  assert.equal(activityForUrl(photo.url), undefined)
  assert.equal(activityForUrl(apply.url), 'renew')
  assert.equal(activityForUrl(status.url), undefined)
  const renewal = impactFor(['renew'])
  assert.equal(renewal.visits, 1)
  assert.equal(renewal.papers, 0)
  assert.match(renewal.rows[0].condition, /수령은 방문/)
})

test('only the exact service code on an official page survives extra navigation parameters', () => {
  const url = guides.schoolGraduation.tasks[0].url
  assert.equal(activityForUrl(url.replace('www.', 'm.') + '&Mcode=1020'), 'schoolGraduation')
  for (const invalid of [
    'not a url', 'javascript:alert(1)', url.replace('https:', 'http:'),
    url.replace('www.gov.kr', 'www.gov.kr.example.org'), url.replace('www.', 'username@www.'),
    url.replace('/mw/', '/other/'), url + '0', url + '&CappBizCD=13100000015',
    url.replace('13410000020', '00000000000'), guides.schoolGraduation.tasks[1].url,
  ]) assert.equal(activityForUrl(invalid), undefined)
})

test('each supported route has one actionable destination and an explicit condition', () => {
  const comparison = impactFor(guideIds)
  assert.deepEqual(comparison.rows.filter(row => row.paper).map(row => row.id), ['resident', 'family'])
  for (const row of comparison.rows) {
    assert.ok(row.condition.trim())
    assert.equal(guides[row.id].tasks.filter(task => activityForUrl(task.url) === row.id).length, 1)
  }
  const ids = ['move', 'leaseDate', 'nationalTax', 'schoolGraduation', 'schoolTranscript', 'land', 'military']
  const { visits, papers, rows, merged } = impactFor(ids)
  assert.deepEqual(rows.map(row => row.id), ids)
  assert.deepEqual([visits, papers, merged], [ids.length, 0, 1])
})

const resident = guides.resident.tasks[1]
const family = guides.family.tasks[1]
const answer = (sources = [resident], patch = {}) => ({
  question: '등본', result: { status: 'responded', sources, laws: [], ...patch },
})
const yes = (turn, ...savings) => ({ ...turn, resolution: { resolved: true, savings } })
const both = { id: 'resident', paper: true, visit: true }
const empty = { rows: [], visits: 0, papers: 0 }

test('reading an answer, a link, a QR or reporting resolution alone cannot earn credit', () => {
  const turn = answer([resident, family], { suggestion: { guides: ['resident', 'family'] } })
  const oldActivity = { resident: { opened: true }, family: { qr: true } }
  assert.deepEqual(summaryFor([turn, turn], oldActivity), empty)
  assert.deepEqual(summaryFor([yes(turn), { ...turn, resolution: { resolved: false } }]), empty)
  assert.deepEqual(summaryFor([yes(turn, { ...both, visit: false, paper: false })]), empty)
  assert.deepEqual(summaryFor([answer([resident], { resolution: { resolved: true, savings: [both] } })]), empty)
  assert.deepEqual(summaryFor([yes(turn, { id:'move', visit:true })]), empty)
})

test('small talk, pending questions and ungrounded answers cannot receive savings', () => {
  for (const t of [answer([]), answer([resident], { status:'waiting_for_user' }),
    answer([resident], { contextQuestion:null }), answer([resident], { status:'needs_information' })]) {
    assert.equal(canResolve(t), false)
    assert.deepEqual(summaryFor([yes(t, both)]), empty)
  }
  const legal = answer([], { laws: [{ title:'법령', url:'https://www.law.go.kr' }] })
  assert.equal(canResolve(legal), true)
  assert.deepEqual(summaryFor([yes(legal, both)]), empty)
})

test('visit and print choices are independent and can be corrected or removed', () => {
  const print = yes(answer(), { ...both, visit:false })
  const trip = yes(answer(), { ...both, paper:false })
  const counts = turns => {
    const { visits, papers, rows } = summaryFor(turns)
    return [visits, papers, rows.length]
  }
  assert.deepEqual(counts([trip]), [1,0,1])
  assert.deepEqual(counts([print]), [0,1,1])
  assert.deepEqual(counts([print, trip, trip, print]), [1,1,1])
  assert.deepEqual(counts([print, { ...trip, resolution: { resolved:false } }]), [0,1,1])
  assert.deepEqual(counts([]), [0,0,0])
})

test('only the chosen tasks in a multi-service reply count, a repeated task counts once', () => {
  const turn = answer([resident, family], { suggestion:{ guides:['family','move'] } })
  assert.deepEqual(savingsFor(turn).map(row => row.id), ['resident','family'])
  const second = yes(turn, { id:'family', visit:true, paper:false })
  assert.deepEqual(summaryFor([second]).rows.map(row => row.id), ['family'])
  const combined = summaryFor([yes(turn, both), second, second])
  assert.deepEqual([combined.visits,combined.papers], [2,1])
})

test('passport renewal allows one confirmed application trip, no print or pickup', () => {
  const turn = answer([{url:'https://www.passport.go.kr/home/kor/contents.do?menuPos=7'}, guides.renew.tasks[1]])
  assert.deepEqual(savingsFor(turn).map(row => row.id), ['renew'])
  const result = summaryFor([yes(turn, { ...both, id:'renew' })])
  assert.deepEqual([result.visits,result.papers], [1,0])
  assert.deepEqual(savingsFor(answer([guides.renew.tasks[2]])), [])
})

test('mixed passport citations cannot turn an online renewal into postal collection in either order', () => {
  const question = '여권을 온라인으로 재발급 받을 때도 가능한가요?'
  const renew = guides.renew.tasks[1]
  for (const first of [guides.first.tasks[1], guides.minor.tasks[0]]) {
    for (const sources of [[first, renew], [renew, first]]) {
      for (const suggestion of [undefined, {guides:['renew']}, {guides:['first']}]) {
        const turn = { ...answer(sources, {suggestion}), question }
        assert.deepEqual(relatedGuides(turn.result, question), ['renew'])
        const options = savingsFor(turn)
        assert.deepEqual(options.map(row => row.id), ['renew'])
        assert.ok(options[0].visit && !options[0].pickup && !options[0].revisit)
        assert.deepEqual(summaryFor([yes(turn, {id:'first', pickup:true}, {id:'renew', pickup:true})]), empty)
      }
      const followUp = answer(sources, { contextQuestion:'온라인도 가능한가요?', suggestion:{guides:['renew']} })
      assert.deepEqual(savingsFor(followUp).map(row => row.id), ['renew'])
      assert.deepEqual(savingsFor(answer(sources)), [])
      const initial = answer(sources, {contextQuestion:'첫 여권 발급', suggestion:{guides:['renew']}})
      assert.deepEqual(savingsFor(initial).map(row => row.id), [first === guides.first.tasks[1] ? 'first' : 'minor'])
    }
    assert.deepEqual(savingsFor({ ...answer([first], {suggestion:{guides:['renew']}}), question }), [])
  }
})

test('checklist answers constrain new choices without silently changing previous confirmations', () => {
  const paper = nextActivity({}, {type:'delivery',ids:['resident'],value:'paper'})
  const turn = answer([resident, family], { suggestion:{ guides:['family'] } })
  assert.deepEqual(savingsFor(turn,paper).map(row => row.paper), [false,true])
  const reported = nextActivity(paper, {type:'reported', value:true})
  const date = answer([guides.leaseDate.tasks[1]])
  assert.deepEqual(savingsFor(date,reported), [])
  assert.equal(savingsFor(date,nextActivity(reported,{type:'reported',value:false})).length, 1)
  assert.deepEqual(summaryFor([date]), empty)
  assert.equal(summaryFor([yes(turn,both)]).papers, 1)
})

test('a first passport never earns an application trip even when an online renewal source is attached', () => {
  for (const id of ['first', 'minor']) {
    const guide = id === 'first' ? guides.first.tasks[1] : guides.minor.tasks[0]
    const turn = answer([guide, guides.first.tasks[2], guides.renew.tasks[1]], {
      contextQuestion: id === 'first' ? '여권 최초 발급' : '자녀 첫 여권 발급',
      suggestion: {guides: [id, 'renew']},
    })
    const options = savingsFor(turn)
    assert.deepEqual(options.map(item => item.id), [id])
    assert.equal(options[0].visit, false)
    assert.ok(options[0].pickup && options[0].revisit && options[0].paper)
    assert.deepEqual(summaryFor([yes(turn), yes(turn, { id, visit:true })]), empty)
    const post = yes(turn, { id, pickup:true, visit:true })
    const papers = yes(turn, { id, revisit:true, paper:true, sheets:3 })
    assert.equal(summaryFor([post, post]).visits, 1)
    const result = summaryFor([post, papers, papers])
    assert.deepEqual([result.visits, result.papers, result.rows[0].application], [2,3,false])
    assert.equal(summaryFor([papers]).visits, 1)
    assert.deepEqual(summaryFor([{ ...papers, resolution:{resolved:false}}]), empty)
  }
})

test('status, photo, generic information and pickup alone do not unlock a passport saving', () => {
  for (const source of [guides.first.tasks[0], guides.renew.tasks[0], guides.renew.tasks[2], guides.first.tasks[2],
    {url:'https://www.passport.go.kr/home/kor/contents.do?menuPos=32'}]) {
    assert.deepEqual(savingsFor(answer([source], {contextQuestion:'여권 최초 발급'})), [])
  }
  const gov = {url:'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=12600000001'}
  assert.deepEqual(savingsFor(answer([gov], {contextQuestion:'여권'})), [])
  assert.equal(savingsFor(answer([gov], {contextQuestion:'첫 여권 발급'}))[0].id, 'first')
  const renew = answer([guides.renew.tasks[1]])
  assert.deepEqual(summaryFor([yes(renew, {id:'renew', pickup:true, revisit:true, paper:true, sheets:3})]), empty)
})

test('only confirmed whole sheets count, with overlapping reports deduplicated per service', () => {
  for (const [id, source] of [['resident',resident], ['move',guides.move.tasks[0]], ['schoolGraduation',guides.schoolGraduation.tasks[0]]]) {
    const turn = answer([source])
    const report = sheets => yes(turn, {id, paper:true, sheets})
    for (const invalid of [0, -2, 1.5, NaN, '1', Infinity, 1000]) {
      assert.deepEqual(summaryFor([report(invalid)]), empty)
    }
    assert.deepEqual(summaryFor([yes(turn,{id, paper:false, sheets:6})]), empty)
    assert.equal(summaryFor([report(4), report(4), report(2)]).papers, 4)
    assert.equal(summaryFor([report(2)]).papers, 2)
    assert.equal(summaryFor([report(2)]).visits, 0)
  }
})
