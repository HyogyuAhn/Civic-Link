import assert from 'node:assert/strict'
import test from 'node:test'
import { guides, guideFor, guideIds } from '../src/steps.ts'
import { lifeSources } from '../src/lifeSteps.ts'
import { moreSources } from '../src/moreSteps.ts'
import { checkPhotoFile } from '../src/photo.ts'

function recommend(url, question = '', status = 'responded') {
  return guideFor({ sources: [{ url }], status }, question)
}

test('each supplementary service links to its own official task', () => {
  for (const [url,id] of [...lifeSources, ...moreSources]) assert.equal(recommend(url), id)
  for (const id of guideIds) {
    const { tasks } = guides[id]
    assert.ok(tasks.length && tasks.length <= 3)
    for (const { url } of tasks) {
      const parsed = new URL(url)
      assert.equal(parsed.protocol, 'https:')
      assert.match(parsed.hostname, /\.(?:go|gov|scourt|dpaper|academyinfo|iros|schoolinfo|eais)\.kr$/)
      assert.ok(!parsed.username && !parsed.password && !parsed.hash)
    }
  }
})

test('only trusted evidence can trigger a service, never model text or query parameters', () => {
  const url = 'https://m.gov.kr/mw/AA020InfoCappView.do?CappBizCD=13100000015'
  assert.equal(recommend(url + '&Mcode=1020'), 'resident')
  assert.equal(recommend(url + '&CappBizCD=13100000016'), undefined)
  assert.equal(recommend(url.replace('m.gov.kr','evil.example'), '여권'), undefined)
  assert.equal(recommend(url, '여권', 'waiting_for_user'), undefined)
  assert.equal(recommend('https://www.passport.go.kr/home/kor/contents.do?menuPos=4'), 'minor')
  assert.equal(recommend('https://www.gov.kr/portal/service/serviceInfo/126200000030'), 'renew')
  assert.equal(recommend('https://www.dpaper.kr/ewp/smm/elcrtInfo.do','회사에 등본을 내려면?'), 'resident')
  assert.equal(recommend('https://www.dpaper.kr/ewp/smm/elcrtInfo.do','등기부등본'), 'wallet')
})

test('local inspection rejects excess size, wrong format, bad headers and incorrect dimensions before decoding', async () => {
  assert.match(await checkPhotoFile(new File(['abc'],'test.png')), /JPG/)
  assert.match(await checkPhotoFile(new File([new Uint8Array(512001)],'test.jpg')), /500KB/)
  assert.match(await checkPhotoFile(new File([new Uint8Array([255,216,255,1,0,0])],'test.jpg')), /읽지/)
  const frame = new Uint8Array([255,216,255,192,0,11,8,2,19,1,138,1,1,1,0])
  assert.match(await checkPhotoFile(new File([frame],'test.jpg')), /394 × 531px/)
})
