import assert from 'node:assert/strict'
import test from 'node:test'
import { benefitInfo, documentChecks, suggestedPlan } from '../src/nextStepData.ts'

test('a plan follows selected guide IDs and counts only distinct overlapping links', () => {
  assert.equal(suggestedPlan(), undefined)
  assert.equal(suggestedPlan(['toString', '__proto__', 'https://example.org', ['family']]), undefined)
  const combined = suggestedPlan(['family', 'resident', 'family', 'wallet'])
  assert.deepEqual(combined.ids, ['family', 'resident', 'wallet'])
  assert.match(combined.title, /가족관계증명서/)
  assert.equal(combined.shared, 2)
  assert.equal(suggestedPlan(['university', 'transcript']).shared, 2)
  assert.equal(suggestedPlan(['nationalTax', 'localTax']).shared, 0)
})

test('only published program IDs can supply a benefit link or rate', () => {
  for (const id of [undefined, 'constructor', '__proto__', 'resident', 'https://example.org', ['phone']]) {
    assert.equal(benefitInfo(id), undefined)
  }
  for (const id of ['phone', 'recycle', 'bike', 'receipt']) {
    const info = benefitInfo(id)
    assert.equal(info.points, true)
    assert.equal(new URL(info.url).hostname, 'www.cpoint.or.kr')
    assert.match(info.detail, /원/)
  }
  for (const id of ['energy', 'seoulTax', 'seoulWater']) assert.equal(benefitInfo(id).points, false)
})

test('a document is counted across distinct gov.kr services and retains each condition', () => {
  const url = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000056'
  const service = { title: '지방세 납세증명서 발급', url, condition: '본인 신청 · 담당 공무원 확인' }
  const other = { ...service, title: '지방세 세목별 과세증명서 발급', url: url.slice(0,-2) + '84' }
  const rejected = [
    url.replace('https:', 'http:'), url.replace('www.gov.kr', 'www.gov.kr.example.org'),
    url.replace('www.gov.kr', 'www.gov.kr@example.org'), 'javascript:alert(1)',
  ].map(url => ({ ...service, url }))
  const checks = services => documentChecks([{ document: '주민등록등(초)본', services }])
  assert.deepEqual(checks(rejected), [])
  const [entry] = checks([service, { ...other, url: other.url.replace('www.', 'm.') + '&Mcode=1020' }, ...rejected])
  assert.equal(entry.count, 2)
  assert.deepEqual(entry.services, [service, other])
})

test('reply views suppress unrelated tools and count a source once across both groups', async () => {
  const { extraFor, references } = await import('../src/nextStepData.ts')
  const source = {title:'등본',url:'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000015'}
  const result = { status:'responded', sources:[source,source], laws:[source], answer:'발급 안내' }
  const turn = { question:'등본', result }
  assert.deepEqual(references(result), { sources:[source], laws:[], count:1 })
  assert.deepEqual(extraFor(turn).plan.ids, ['resident'])
  assert.equal(extraFor({result:{...result,contextQuestion:null}}), undefined)
  assert.equal(extraFor({result:{...result,status:'waiting_for_user'}}), undefined)
  assert.equal(extraFor({question:'감사', result:{...result,sources:[]}}), undefined)
  assert.deepEqual(extraFor({result:{...result,suggestion:{guides:['family','resident']}}}).plan.ids, ['family','resident'])
})
