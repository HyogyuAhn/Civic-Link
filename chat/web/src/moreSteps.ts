const record = (code: string) => 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=' + code
const schoolGraduation = record('13410000020')
const schoolTranscript = record('13410000016')
const university = record('13404000009')
const transcript = record('13404000008')

// Keep the attachment names visible before a phone starts a file download.
const employment = 'https://www.moel.go.kr/local/ulsandongbu/info/policydata/view.do?bbs_seq=20250300356'
const lease = 'https://www.moj.go.kr/bbs/moj/118/575868/artclView.do'
const shop = 'https://www.moj.go.kr/bbs/moj/119/606470/artclView.do'
const shopOriginal = 'https://www.moj.go.kr/bbs/moj/119/606469/artclView.do'

const schoolContact = {
  label: '온라인 발급이 안 되면 학교 찾기',
  detail: '학교알리미에서 학교명을 검색하세요. 방문 전에 행정실에 해당 연도 기록과 발급 방법을 문의하세요.',
  url: 'https://www.schoolinfo.go.kr/Main.do',
}
const campus = {
  label: '방문 없이 받으려면 소속 대학 찾기',
  detail: '대학알리미에서 학교를 찾아 대학 홈페이지의 증명발급 안내를 확인하세요. 직접 발급 방법과 비용은 학교마다 달라요.',
  url: 'https://m.academyinfo.go.kr/search/search.do',
}
const bundle = {
  label: '졸업·성적증명서가 모두 필요하면 한 번에 신청',
  detail: '정부24에서 필요한 증명서를 함께 신청하고 가까운 행정기관 등에서 방문 수령하세요.',
  url: record('SG4CADM3001'),
}
const report = {
  label: '주택 임대차 신고와 확정일자 확인',
  detail: '신고 대상이면 계약일부터 30일 안에 신고하세요. 계약서를 함께 제출하고 접수가 완료되면 확정일자를 따로 신청할 필요가 없어요.',
  url: 'https://rtms.molit.go.kr/',
}

export const moreGuides = {
  schoolGraduation: {
    name: '초·중·고 졸업증명서',
    action: '졸업 연도와 온라인 발급 확인하기',
    tasks: [
      { label: '정부24에서 졸업·졸업예정증명서 발급', url: schoolGraduation,
        detail: '졸업증명은 1982년 2월 졸업자부터, 졸업예정증명은 마지막 학년 재학생이 대상이에요. 온라인은 본인만 신청할 수 있고 무료예요.' },
      schoolContact,
    ],
  },
  schoolTranscript: {
    name: '중·고등학교 성적증명서',
    action: '중·고등학교 성적증명서 발급하기',
    tasks: [
      { label: '정부24에서 중등학교 성적증명 발급', url: schoolTranscript,
        detail: '2003년 1월 이후 고등학교 졸업자부터 발급 가능해요. 온라인은 본인만 신청할 수 있고 무료예요.' },
      schoolContact,
    ],
  },
  university: {
    name: '대학교 졸업증명서',
    action: '대학 직접 발급과 정부24 신청 방법 보기',
    tasks: [
      campus,
      { label: '정부24에서 대학 졸업·졸업예정증명서 신청', url: university,
        detail: '온라인 신청은 본인만 가능해요. 졸업과 졸업예정 중 필요한 서류를 고르고 수령할 기관을 확인하세요.' },
      bundle,
    ],
  },
  transcript: {
    name: '대학교 성적증명서',
    action: '대학교 성적증명서 발급 방법 보기',
    tasks: [
      campus,
      { label: '정부24에서 대학교 성적증명 신청', url: transcript,
        detail: '온라인은 본인만 신청할 수 있어요. 수령 기관과 수수료를 확인하고 방문할 때는 신분증을 챙기세요.' },
      bundle,
    ],
  },
  employment: {
    name: '표준근로계약서',
    action: '근로계약서 양식과 작성 항목 확인하기',
    tasks: [
      { label: '고용노동부에서 근로계약서 양식 받기', url: employment,
        detail: '첨부파일 중 ‘개정 표준근로계약서(2025년, 배포).hwp’를 선택하세요. 함께 올라온 표준취업규칙은 별도 서식이에요.' },
      { label: '서명 전에 근로조건 확인', url: 'https://1350.moel.go.kr/home/hp/data/faqView.do?faq_idx=1000000816',
        detail: '임금 항목과 계산·지급 방법, 소정근로시간, 휴일, 연차 유급휴가가 기재됐는지 확인하세요. 사용자는 근로자에게 서면으로 교부해야 해요.' },
    ],
  },
  lease: {
    name: '주택 임대차계약서',
    action: '전월세 계약서 양식과 신고 방법 보기',
    tasks: [
      { label: '법무부 주택임대차 표준계약서 받기', url: lease,
        detail: '작성할 때는 첨부된 ‘사용용’ 한글 파일을 선택하세요. 서명 전 ‘원본게시용’ PDF와 비교해 달라진 조항과 특약을 확인하세요.' },
      report,
    ],
  },
  shop: {
    name: '상가 임대차계약서',
    action: '상가 계약서 양식과 비교용 원본 받기',
    tasks: [
      { label: '법무부 상가건물 임대차계약서 받기', url: shop,
        detail: '점포 등 상가용 서식이에요. 2026년 5월 12일 개정된 ‘사용용’ 한글 파일을 내려받아 작성하세요.' },
      { label: '서명 전 원본 PDF와 비교', url: shopOriginal,
        detail: '같은 개정일의 ‘원본게시용’ PDF를 열어 수정한 조항과 관리비 세부 항목, 특약을 확인하세요.' },
    ],
  },
  leaseDate: {
    name: '주택 임대차 확정일자',
    action: '확정일자를 따로 받아야 하는지 확인하기',
    tasks: [
      { ...report, detail: '임대차 신고 때 계약서를 제출하고 접수가 완료됐다면 확정일자를 이미 받은 것으로 봐요. 전입신고만 했다면 계약서 제출 여부를 확인하세요.' },
      { label: '별도 신청이 필요하면 인터넷등기소 열기', url: 'https://www.iros.go.kr/',
        detail: '임대인이나 임차인이 전자확정일자를 신청할 수 있어요. 개인은 본인 확인용 인증서와 계약서 전자파일을 준비하세요. 수수료는 500원이에요.' },
      { label: '방문하려면 주택 관할 주민센터 찾기', url: 'https://www.juso.go.kr/ahs/ahsInfoMyArea',
        detail: '임차한 집 주소로 관할 주민센터를 검색하세요. 방문할 때는 임대차계약서 원본과 신분증을 챙기세요.' },
    ],
  },
} satisfies Record<string, { name: string; action: string; tasks: { label: string; detail: string; url: string }[] }>

export const moreSources: [string, keyof typeof moreGuides][] = [
  [schoolGraduation, 'schoolGraduation'], [schoolTranscript, 'schoolTranscript'],
  [university, 'university'], [transcript, 'transcript'],
  [employment, 'employment'], [lease, 'lease'], [shop, 'shop'], [shopOriginal, 'shop'],
  ['https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2200000104061', 'leaseDate'],
  ['https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031734331', 'leaseDate'],
  ['https://www.law.go.kr/LSW/lsInfoR.do?ancYnChk=0&chrClsCd=010202&efYd=20210610&lsiSeq=232367', 'leaseDate'],
  ['https://law.go.kr/lsLawLinkInfo.do?chrClsCd=010202&lsJoLnkSeq=1015159531', 'leaseDate'],
]
