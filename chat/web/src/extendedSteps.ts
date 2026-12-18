// Each ID is the CappBizCD of the Government24 source in the local corpus.
// Rebuild the destination without tracking parameters from mobile or search links.
function service(code: string, name: string, action: string, detail: string) {
  const url = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=' + code
  return { name, action, tasks: [{ label: '정부24에서 ' + name + ' 확인', url, detail }] }
}

export const extendedGuides = {
  landUse: service('15000000013', '토지이용계획확인서', '열람만 해도 되는지 확인하기',
    '토지이용계획만 궁금하다면 확인서를 발급받기 전에 토지이음에서 열람해 보세요.'),
  landPrice: service('15000000012', '개별공시지가확인서', '공시지가 확인서 신청 준비하기',
    '제출처에 필요한 공시 연도와 지번을 먼저 물어보고, 신청 전에 해당 지역의 수수료를 확인하세요.'),
  oldRegister: service('12700000044', '제적등본·초본', '제적등본과 초본 구분하기',
    '제출처에 가족 전체 기록이 필요한지, 본인 기록만 필요한지 물어보고 등본과 초본 중 하나를 고르세요.'),
  basicSupport: service('14600000280', '국민기초생활수급자증명서', '필요한 급여 종류 확인하기',
    '교육급여만 따로 증명해야 하는지 제출처에 먼저 묻고, 해당 증명서를 발급하는 기관을 확인하세요.'),
  disability: service('14600000273', '장애인증명서', '장애인증명서 발급 언어 확인하기',
    '국문과 영문 중 어느 쪽이 필요한지 제출처에 확인한 뒤 필요한 언어로만 신청하세요.'),
  singleParent: service('10601000001', '한부모가족증명서', '신청 자격과 신분증 확인하기',
    '친권자나 후견인이 대신 방문한다면 신청 자격과 인정되는 신분증을 미리 확인하세요.'),
  suspended: service('12100000017', '휴업사실증명', '이미 신청한 휴업사실증명 찾기',
    '온라인으로 신청한 적이 있다면 다시 발급받기 전에 정부24 ‘나의 신청내역’에서 열람할 수 있는지 확인하세요.'),
  closed: service('12100000019', '폐업사실증명', '폐업사실증명 발급 전 확인하기',
    '휴업과 폐업 중 어느 사실을 증명해야 하는지, 영문 서류도 필요한지 확인한 뒤 신청하세요.'),
  taxPayments: service('12100000018', '국세 납부내역증명', '납부내역과 납세증명 구분하기',
    '제출처에 실제 납부일과 금액이 필요한지, 체납 여부를 확인하려는지 물어보고 서류를 고르세요.'),
  vatBase: service('12100000331', '부가가치세 과세표준증명', '부가세 신고 기간 확인하기',
    '증명서를 발급받기 전에 어느 기간의 부가가치세 신고 내역이 필요한지 제출처에 확인하세요.'),
  exemptRevenue: service('12100000329', '부가가치세 면세사업자 수입금액증명', '면세사업자 수입금액증명 확인하기',
    '제출처가 요구하는 서류가 면세사업자 수입금액증명인지 확인하고 국문과 영문 중 필요한 쪽을 고르세요.'),
  schoolRecord: service('13410000019', '학교생활기록부', '생활기록부 발급 가능 연도 확인하기',
    '학교에 가기 전에 졸업 연도와 학교급을 기준으로 온라인 발급 대상인지 확인하세요.'),
  equivalency: service('13404000021', '검정고시 합격증명', '검정고시 증명서 종류 확인하기',
    '제출처에 합격 사실만 증명하면 되는지, 성적도 필요한지 확인하고 서류를 준비하세요.'),
  military: service('13000000016', '병적증명서', '병적증명서를 초본으로 대신할 수 있는지 확인하기',
    '병역사항이 적힌 주민등록초본이 있다면 별도 발급 전에 정부24의 대체 조건과 제출처의 인정 여부를 확인하세요.'),
  farmland: service('13800000014', '농지대장 등본', '농지대장 발급과 변경 구분하기',
    '농지대장을 새로 만들거나 내용을 고쳐야 한다면 등본을 신청하기 전에 농지 소재지 관할 기관에 문의하세요.'),
}

type ExtendedId = keyof typeof extendedGuides
export const extendedSources: [string, ExtendedId][] =
  (Object.keys(extendedGuides) as ExtendedId[]).map(id => [extendedGuides[id].tasks[0]!.url, id])
