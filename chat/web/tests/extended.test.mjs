import assert from 'node:assert/strict'
import test from 'node:test'
import { extendedGuides, extendedSources } from '../src/extendedSteps.ts'

test('additional government services use distinct canonical URLs and specific preparation tips', () => {
  const codes = [
    '15000000013', '15000000012', '12700000044', '14600000280', '14600000273',
    '10601000001', '12100000017', '12100000019', '12100000018', '12100000331',
    '12100000329', '13410000019', '13404000021', '13000000016', '13800000014',
  ]
  const base = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD='
  assert.deepEqual(new Set(extendedSources.map(([url]) => url)), new Set(codes.map(code => base + code)))
  assert.equal(extendedSources.length, codes.length)
  const tips = new Set()
  for (const [url, id] of extendedSources) {
    const { tasks, name, action } = extendedGuides[id]
    assert.ok(name && action && tasks[0].detail)
    assert.equal(tasks[0].url, url)
    tips.add(tasks[0].detail)
  }
  assert.equal(tips.size, codes.length)
})
