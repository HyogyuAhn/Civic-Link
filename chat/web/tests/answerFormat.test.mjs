import assert from 'node:assert/strict'
import test from 'node:test'
import { parseAnswer, field } from '../src/answerFormat.ts'

test('preserve plain answers, decimals, times, fees, dates and legal exceptions', () => {
  const text = '안녕하세요!\n무엇을 도와드릴까요?'
  assert.deepEqual(parseAnswer(text), [{ kind: 'paragraph', text }])
  const facts = '2026. 1. 1. 기준\n제12조 제2항에 따른 예외가 있습니다.\n접수는 09:30부터예요.\n3.5cm, 5,500원'
  assert.deepEqual(parseAnswer(facts), [{ kind: 'paragraph', text: facts }])
})

test('handle list headings and multiple lines in numbered entries from the plain-text response', () => {
  const [heading, list] = parseAnswer('신청 방법\n• 본인\n• 위임인')
  assert.deepEqual(heading, { kind: 'heading', text: '신청 방법' })
  assert.deepEqual(list, { kind: 'list', ordered: false, items: [{ text: '본인' }, { text: '위임인' }] })
  const [ordered] = parseAnswer('1. 본인이 신청하는 경우\n신분증\n3) 대리인이 신청하는 경우\n대리인 신분증\n위임장\n위임인 신분증')
  assert.deepEqual(ordered.items, [
    { value: 1, text: '본인이 신청하는 경우\n신분증' },
    { value: 3, text: '대리인이 신청하는 경우\n대리인 신분증\n위임장\n위임인 신분증' },
  ])
})

test('keep bold text, short Korean field labels and values in source order', () => {
  const parts = parseAnswer('## 온라인 신청\r\n**수수료**: 500원\n신청 방법：**본인만** 가능\n\n단, 방문 수령해야 합니다.')
  assert.deepEqual(parts.map(b => b.kind), ['heading', 'fields', 'paragraph'])
  assert.deepEqual(parts[1].rows, [['수수료','500원'], ['신청 방법','**본인만** 가능']])
  assert.deepEqual(field('**수수료:** 5,500원'), ['수수료', '5,500원'])
  assert.equal(parts[2].text, '단, 방문 수령해야 합니다.')
})

test('parse Markdown tables only with a valid rule and preserve malformed trailing rows', () => {
  const result = parseAnswer('| 경로 | 수수료 |\n| :--- | ---: |\n| 온라인 | 500원 |\n| 방문 | 600원 |\n| 예외 | 1 | 2 |')
  assert.deepEqual(result[0], { kind: 'table', headers: ['경로','수수료'], rows: [['온라인','500원'],['방문','600원']] })
  assert.equal(result[1].text, '| 예외 | 1 | 2 |')
  assert.equal(parseAnswer('본인 | 대리인\n제출 | 제시')[0].kind, 'paragraph')
})

test('model-supplied markup and links have no privileged block type', () => {
  const text = '<img src=x onerror=alert(1)>\n[신청](javascript:alert(1))'
  assert.deepEqual(parseAnswer(text), [{ kind: 'paragraph', text }])
})

test('replace only the duplicated series above a table, retaining conditions and footnotes', () => {
  const title = '만 18세 이상 성인 기준 10년 복수여권 발급 수수료'
  const table = '| 구분 | 26면 | 58면 |\n| --- | --- | --- |\n| 만 18세 이상 (10년) | 49,000원 | 52,000원 |'
  const extra = '국제교류기여금이 포함된 금액이며, 온라인 결제 시 별도 이용료가 부과됩니다. 기존 여권의 잔여 유효기간만 받는 재발급은 27,000원입니다.'
  const parts = parseAnswer(title + '는 26면 49,000원, 58면 52,000원입니다.\n\n' + table + '\n\n' + extra)
  assert.deepEqual(parts, [{ kind: 'heading', text: title }, ...parseAnswer(table), { kind: 'paragraph', text: extra }])
})

test('require the exact ordered labels, units, values and scope for a comparison', () => {
  const grid = '\n\n구분 | 처리 기간\n--- | ---\n온라인 | 1일\n방문 | 2일'
  const title = '신청 처리 기간'
  const statement = title + '은 온라인은 1일, 방문은 2일입니다.'
  assert.deepEqual(parseAnswer(statement + grid)[0], { kind: 'heading', text: title })
  for (const text of [
    title + '은 온라인은 2일, 방문은 1일입니다.',
    title + '은 온라인은 1일, 방문은 2시간입니다.',
    title + '은 온라인은 1일, 방문은 2일이 아닙니다.',
    title + '은 온라인은 1일, 방문은 최대 2일입니다.',
    title + '은 온라인은 1일입니다.',
    '휴일은 제외합니다. ' + statement,
    statement + ' 단, 추가 확인 시 더 걸립니다.',
  ]) assert.deepEqual(parseAnswer(text + grid)[0], { kind: 'paragraph', text })
  assert.equal(parseAnswer(statement + grid.replace('처리 기간', '최소 처리 기간'))[0].kind, 'paragraph')
})
