// Keep QR destinations independent of free-form chat text and citation parameters.
const record = (code: string) => 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=' + code
const income = record('12100000021')
const nationalTax = record('12100000011')
const localTax = record('13100000056')
const assessedTax = record('13100000084')
const business = record('12100000016')
const building = record('15000000098')
const land = record('13100000026')
const vehicle = record('15000000334')

export const lifeGuides = {
  income: {
    name: '소득금액증명',
    action: '소득금액증명 신청하기',
    tasks: [
      { label: '정부24에서 소득금액증명 발급', url: income,
        detail: '제출처에서 요구하는 소득 연도를 먼저 확인하세요. 온라인 신청은 본인만 가능하고 수수료는 없어요.' },
    ],
  },
  nationalTax: {
    name: '국세 납세증명서',
    action: '국세 납세증명서 신청하기',
    tasks: [
      { label: '정부24에서 국세 납세증명서 발급', url: nationalTax,
        detail: '국세 체납 여부를 증명할 때 쓰는 서류예요. 온라인은 본인만 신청할 수 있고, 일반용은 근무시간 내 3시간 이내에 처리돼요.' },
    ],
  },
  localTax: {
    name: '지방세 납세증명서',
    action: '지방세 납세증명서 신청하기',
    tasks: [
      { label: '정부24에서 지방세 납세증명서 발급', url: localTax,
        detail: '지방세 체납 여부를 증명할 때 선택하세요. 본인은 온라인으로 무료 신청할 수 있어요. 대리 신청은 구비서류를 먼저 확인하세요.' },
    ],
  },
  assessedTax: {
    name: '지방세 세목별 과세증명서',
    action: '세목별 과세증명서 신청하기',
    tasks: [
      { label: '정부24에서 세목별 과세증명서 발급', url: assessedTax,
        detail: '지방세가 어떤 항목에 부과됐는지 증명할 때 쓰세요. 온라인에서는 본인이 무료로 신청할 수 있어요.' },
    ],
  },
  business: {
    name: '사업자등록증명',
    action: '사업자등록증명 신청하기',
    tasks: [
      { label: '정부24에서 사업자등록증명 발급', url: business,
        detail: '이미 등록한 사업 내역을 증명할 때 쓰세요. 국문과 영문 중 필요한 서류를 확인한 뒤 본인이 온라인으로 무료 신청하세요.' },
    ],
  },
  building: {
    name: '건축물대장',
    action: '건축물대장 열람·발급하기',
    tasks: [
      { label: '정부24에서 건축물대장 열람 또는 발급', url: building,
        detail: '건축물대장은 누구나 온라인으로 무료 열람·발급할 수 있어요. 평면도가 필요하면 아래 세움터 안내를 확인하세요.' },
      { label: '평면도가 필요할 때 세움터 발급 요건 확인', url: 'https://www.eais.go.kr/moct/bci/aaa01/BCIAAA01V01',
        detail: '건축물현황도는 세움터에서 별도로 신청하세요. 소유자가 아니면 증빙서류를 첨부하고 지자체 승인을 받아야 해요.' },
    ],
  },
  land: {
    name: '토지·임야대장',
    action: '토지·임야대장 열람·발급하기',
    tasks: [
      { label: '정부24에서 토지·임야대장 열람 또는 발급', url: land,
        detail: '지목이나 면적만 확인한다면 열람을, 제출할 등본이 필요하면 발급을 선택하세요. 온라인은 둘 다 무료예요.' },
    ],
  },
  vehicle: {
    name: '자동차등록원부',
    action: '자동차등록원부 신청 자격 확인하기',
    tasks: [
      { label: '정부24에서 자동차등록원부 열람 또는 발급', url: vehicle,
        detail: '필요한 원부가 갑부인지 을부인지 확인하세요. 제3자는 신청 자격을 먼저 확인해야 해요. 온라인 열람과 발급은 무료예요.' },
    ],
  },
} satisfies Record<string, { name: string; action: string; tasks: { label: string; detail: string; url: string }[] }>

export const lifeSources: [string, keyof typeof lifeGuides][] = [
  [income, 'income'], [nationalTax, 'nationalTax'], [localTax, 'localTax'], [assessedTax, 'assessedTax'],
  [business, 'business'], [building, 'building'], [land, 'land'], [vehicle, 'vehicle'],
]
