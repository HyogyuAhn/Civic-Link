import { extendedGuides, extendedSources } from './extendedSteps.ts'
import { lifeGuides, lifeSources } from './lifeSteps.ts'
import { moreGuides, moreSources } from './moreSteps.ts'
import type { Reply } from './model'

// Only catalogued public destinations can be copied or encoded. Never encode
// a chat response, session ID, user-supplied URL or source query string.
const mofa = 'https://www.passport.go.kr/home/kor/'
const guide = (menu: number) => mofa + 'contents.do?menuPos=' + menu
const gov = 'https://www.gov.kr/'
const service = (code: string) => gov + 'portal/service/serviceInfo/' + code
const record = (code: string) => gov + 'mw/AA020InfoCappView.do?CappBizCD=' + code
const office = mofa + 'substitutional/index.do?menuPos=28'
const photo = mofa + 'onlinePhotoVerify/index.do?menuPos=33'
const renew = service('126200000030')
const status = service('126200000038')
const lost = service('126200000028')
const move = record('13100000016')
const copy = record('13100000015')
const family = 'https://efamily.scourt.go.kr/index.jsp'
const paper = 'https://www.dpaper.kr/'
const inbox = paper + 'bbs/receptinsttinfo/BbsReceptInsttInfoList.do'
const wallet = paper + 'ewp/smm/elcrtInfo.do'
const delivery = guide(45)

export type Task = { label: string; detail: string; url: string; localPhoto?: boolean }
type Guide = { name: string; action: string; tasks: Task[] }

const where: Task = {
  label: '여권 접수처와 야간 운영 확인',
  detail: '가까운 접수처를 찾아 운영 시간과 온라인 신청 여권을 받을 수 있는지 확인하세요.',
  url: office,
}
const checkPhoto: Task = {
  label: '외교부 여권 사진 검증',
  detail: '파일을 먼저 점검하고 얼굴과 배경은 외교부에서 검사하세요. 실제 접수 심사는 별도예요.',
  url: photo, localPhoto: true,
}
const recipient: Task = {
  label: '전자증명서를 받는 기관 찾기',
  detail: '제출할 회사나 기관을 검색하세요. 목록에 있어도 해당 업무에서 전자 제출을 받는지 담당자에게 확인하세요.',
  url: inbox,
}
const send: Task = {
  label: '전자문서지갑 사용법 확인',
  detail: '발급받은 증명서는 휴대폰의 전자문서지갑에서 ‘보내기’로 전달하세요. 단순 열람과 정식 제출은 달라요.',
  url: wallet,
}

export const guides = {
  mail: {
    name: '주거이전 우편물 전송',
    action: '이전 주소로 오는 우편물 전송 신청하기',
    tasks: [{ label: '우편물 전송 신청처와 요금 확인', url: record('17210000001'),
      detail: '전입신고 때 주민센터에서 함께 신청하거나 인터넷우체국을 이용할 수 있어요. 권역과 이용 기간에 따라 요금이 달라져요.' }],
  },
  birth: {
    name: '행복출산 원스톱 서비스',
    action: '출산 지원 통합 신청 확인하기',
    tasks: [{ label: '정부24에서 출산 지원 통합 신청 확인', url: record('17410000001'),
      detail: '출생신고와 함께 또는 신고 후에 아동수당·부모급여·첫만남이용권 등을 신청할 수 있어요. 지원별 자격을 확인하세요. 온라인 대리 신청은 불가해요.' }],
  },
  renew: {
    name: '여권 온라인 재발급',
    action: '사진 검사부터 수령까지 확인하기',
    tasks: [
      checkPhoto,
      { label: '정부24에서 재발급 대상 확인과 신청', url: renew,
        detail: '국내 수령용이에요. 전자여권 발급 이력과 예외 조건을 확인하세요. 신청 후에는 수령처를 바꿀 수 없어요.' },
      { label: '찾으러 가기 전 발급 상태 조회', url: status,
        detail: '온라인 신청은 방문 수령해야 해요. 유효한 기존 여권이 있으면 그 여권을, 없으면 신분증을 챙기세요.' },
    ],
  },
  first: {
    name: '첫 여권 방문 신청',
    action: '접수처와 우편 수령 조건 확인하기',
    tasks: [
      where,
      { label: '만 18세 이상 준비물 확인', url: guide(3),
        detail: '본인 방문이 원칙이에요. 여권발급신청서, 신분증, 최근 6개월 안에 찍은 여권 사진 1매를 준비하세요.' },
      { label: '접수할 때 우편 수령 신청하기', url: delivery,
        detail: '방문 접수 때 개별 배송을 신청하면 다시 찾으러 갈 필요가 없어요. 5,500원으로 카드 결제만 가능하며 온라인 신청·48시간 내 발급은 제외돼요.' },
    ],
  },
  minor: {
    name: '자녀의 첫 여권',
    action: '법정대리인 준비물과 접수처 확인하기',
    tasks: [
      { label: '동의서와 추가 서류 확인', url: guide(4),
        detail: '만 18세 미만은 법정대리인이 직접 신청해도 동의서가 필요해요. 신청하는 사람에 따라 필요한 서류를 확인하세요.' },
      where,
    ],
  },
  loss: {
    name: '여권 분실',
    action: '방문 전 분실 신고 방법 확인하기',
    tasks: [
      { label: '정부24에서 분실 신고 확인', url: lost,
        detail: '신고하면 즉시 여권이 무효가 돼요. 취소할 수 없고 나중에 찾더라도 사용할 수 없어요.' },
      { label: '해외에서 분실한 경우', url: guide(26), detail: '가까운 재외공관에 알리고 새 여권을 신청하는 방법을 확인하세요.' },
      { label: '재발급 서류 확인', url: guide(9), detail: '분실 신고와 재발급은 별도 절차예요. 방문 전에 필요한 서류를 확인하세요.' },
    ],
  },
  passport: {
    name: '여권 사진과 접수처',
    action: '여권 사진과 접수처 미리 확인하기',
    tasks: [checkPhoto, where],
  },
  resident: {
    name: '주민등록등본·초본',
    action: '출력 전에 전자 제출처 찾기',
    tasks: [recipient, { label: '정부24에서 등본·초본 발급', url: copy,
      detail: '온라인으로는 본인만 신청할 수 있어요. 전자 제출이 가능하면 수령 방법으로 전자문서지갑을 선택하세요.' }, send],
  },
  family: {
    name: '가족관계증명서',
    action: '가족관계증명서 전자 제출처 찾기',
    tasks: [recipient, { label: '법원에서 가족관계증명서 발급', url: family,
      detail: '전자 제출이 가능하다면 증명서 발급 시 전자문서지갑으로 받으세요.' }, send],
  },
  wallet: {
    name: '전자증명서 제출',
    action: '출력 전에 전자 제출처 찾기',
    tasks: [recipient, send],
  },
  move: {
    name: '전입신고',
    action: '온라인 신고와 세대주 확인 이어가기',
    tasks: [
      { label: '정부24에서 전입신고', url: move,
        detail: '이사한 날부터 14일 안에 신고하세요. 온라인 대리 신청은 할 수 없어요. 방문이 필요한 경우를 먼저 확인하세요.' },
      { label: '세대주 확인이 필요한 경우 보기', url: gov + 'portal/faq/869?backBtnYn=N',
        detail: '다른 세대에 들어가는 경우 등은 세대주 확인이 필요해요. 확인 없이 8일이 지나면 신고가 자동 취소돼요.' },
      { label: '세대주·전입자 확인 화면 열기', url: gov + 'mw/EgovPageLink.do?gubun=household&link=etc/AA040_multi_icfrm',
        detail: '확인이 필요한 분에게 이 링크를 복사해 보내세요. 본인 인증은 정부24에서 진행해요.' },
    ],
  },
  ...moreGuides,
  ...lifeGuides,
  ...extendedGuides,
} satisfies Record<string, Guide>

export type GuideId = keyof typeof guides
export const guideIds = Object.keys(guides) as GuideId[]

const bySource = new Map<string, GuideId>([
  [record('17210000001'), 'mail'], [record('17410000001'), 'birth'],
  ...lifeSources, ...moreSources, ...extendedSources,
  ['https://efamily.scourt.go.kr/sm/ovs/SmTopEnglishInformation.do?guideCd=0000010003&guideYn=Y', 'family'],
  ['https://1350.moel.go.kr/home/hp/data/faqView.do?faq_idx=1000000816', 'employment'],
  [record('SG4CADM3001'), 'university'],
  [lost, 'loss'], [guide(26), 'loss'], [guide(4), 'minor'], [guide(3), 'first'],
  [renew, 'renew'], [guide(11), 'renew'], [guide(7), 'renew'], [office, 'passport'],
  [guide(9), 'passport'], [guide(32), 'passport'], [guide(12), 'passport'],
  [guide(41), 'passport'], [delivery, 'passport'], [record('12600000001'), 'passport'],
  [guide(2), 'passport'], [move, 'move'], [copy, 'resident'], [family, 'family'], [wallet, 'wallet'],
  [paper + 'bbs/faq/BbsFaqList.do?pageIndex=7', 'wallet'],
  ['https://www.mois.go.kr/frt/bbs/type002/commonSelectBoardArticle.do?bbsId=BBSMSTR_000000000205&nttId=128612', 'wallet'],
])

function matchSource(url: string): GuideId | undefined {
  const direct = bySource.get(url)
  if (direct) return direct
  // Desktop and mobile guides can add navigation parameters. Resolve the
  // single service ID, then use our own canonical URL for every action.
  try {
    const source = new URL(url)
    if (!['https://www.gov.kr', 'https://m.gov.kr'].includes(source.origin) ||
        source.username || source.password || source.pathname !== '/mw/AA020InfoCappView.do') return
    const ids = source.searchParams.getAll('CappBizCD')
    if (ids.length === 1 && /^(?:\d+|SG4CADM3001)$/.test(ids[0]!)) return bySource.get(record(ids[0]!))
  } catch {
    return
  }
}

function residentCopy(question: string) {
  return /등본|초본/.test(question) && !/등기|건축물|토지|임야|농지|대장|법인|부동산|제적|원부/.test(question)
}

export function guideFor(reply: Reply, question: string): GuideId | undefined {
  if (reply.status !== 'responded') return
  const matches = reply.sources.map(s => matchSource(s.url)).filter((v): v is GuideId => !!v)
  if (matches.includes('loss')) return 'loss'
  if (matches.includes('family') && /기본증명|혼인관계|입양관계/.test(question) && !/가족관계/.test(question)) return
  if (matches.includes('oldRegister') && /제적/.test(question)) return 'oldRegister'
  if (matches.includes('leaseDate') && question.includes('확정일자')) return 'leaseDate'
  // A comparison can cite both first issue and online renewal in either
  // order. A model suggestion may narrow the cited services, never add one.
  const renewal = /재\s*발급|갱신/.test(question)
  const first = /첫|최초|처음/.test(question) && !renewal
  const citedRenewal = matches.includes('renew')
  if (renewal && citedRenewal) return 'renew'
  if (matches.includes('first') || matches.includes('minor')) {
    if (renewal) return 'passport'
    if (citedRenewal && !first) {
      const proposed = reply.suggestion?.guides?.filter(id =>
        (id === 'renew' || id === 'first' || id === 'minor') && matches.includes(id))
      if (proposed?.length !== 1) return 'passport'
      if (proposed[0] === 'renew') return 'renew'
      if (proposed[0] === 'first') return 'first'
    }
    return matches.includes('minor') ? 'minor' : 'first'
  }
  if (first && matches.includes('passport') && reply.sources.some(({url}) =>
    url === record('12600000001') || url === guide(2))) {
    return /자녀|미성년|아이|18세\s*미만/.test(question) ? 'minor' : 'first'
  }
  // Narrow a generic electronic wallet citation, never infer eligibility from a question.
  if (matches.includes('wallet')) {
    if (/가족관계/.test(question)) return 'family'
    if (residentCopy(question)) return 'resident'
  }
  return matches[0]
}

// Keep unrelated references out of a combined action, especially shared household
// and passport sources. The official campus bundle page alone covers both records.
export function relatedGuides(reply: Reply, question: string): GuideId[] {
  const main = guideFor(reply, question)
  if (!main) return []
  const refs = new Set(reply.sources.map(s => matchSource(s.url)))
  if (reply.sources.some(s => s.url === record('SG4CADM3001')) ||
      (refs.has('university') && refs.has('transcript'))) return ['university', 'transcript']
  if (refs.has('move') && refs.has('leaseDate')) return ['leaseDate', 'move']
  const bothDocuments = refs.has('resident') && refs.has('family')
  // The electronic wallet issuance guide explicitly covers both certificates.
  const issuedTogether = reply.sources.some(s => s.url === wallet)
  if ((bothDocuments || issuedTogether) && /가족\s*관계/.test(question) && residentCopy(question)
      && !/말고|대신에|제외|빼고|아니라/.test(question)) return ['resident', 'family']
  return [main]
}
