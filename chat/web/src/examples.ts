import { BookUser, BriefcaseBusiness, Car, FileText, GraduationCap, House, Landmark, Map, ReceiptText, Users } from 'lucide-react'

export const carbon = '회사에 등본을 출력하지 않고 낼 수 있나요?'

// These examples are only shown on demand. No request
// is made until the person has reviewed the wording and presses Send.
export const examples = [
  [House, '이사하면서 전입신고도 하고 예전 집에 오는 우편물도 옮기고 싶어요.'],
  [ReceiptText, '지방세 납세증명서와 세목별 과세증명서를 신청할 때 등본도 두 장 필요한가요?'],
  [GraduationCap, '대학 졸업증명서랑 성적증명서가 필요한데 학교에 두 번 가야 해요?'],
  [Users, '출생신고 하러 가는데 부모급여와 아동수당도 신청할 수 있나요?'],
  [Landmark, '안 쓰는 휴대폰을 재활용하고 싶은데 어디에 반납하면 되나요?'],
  [House, '서울 수도요금 종이 고지서를 없애면 할인받을 수 있나요?'],

  [BookUser, '여권이 만료됐어요. 온라인으로 갱신할 수 있나요?'],
  [FileText, carbon],
  [House, '이사했는데 전입신고는 어떻게 하나요?'],

  [Users, '가족관계증명서는 집에서 어떻게 받나요?'],
  [BriefcaseBusiness, '알바를 시작해요. 근로계약서 양식은 어디서 받나요?'],
  [GraduationCap, '고등학교 졸업증명서를 온라인으로 받을 수 있나요?'],

  [BookUser, '아이의 첫 여권을 만들 때 뭘 챙겨야 해요?'],
  [House, '전세 계약서에 확정일자를 온라인으로 받을 수 있나요?'],
  [ReceiptText, '소득금액증명은 어디에서 신청하나요?'],

  [Car, '중고차를 사기 전에 자동차등록원부를 보고 싶어요.'],
  [Users, '부모님 대신 주민등록등본을 떼려면 뭘 가져가야 해요?'],
  [GraduationCap, '대학 성적증명서를 학교에 안 가고 받을 수 있나요?'],

  [Map, '토지대장과 임야대장은 어디에서 열람하나요?'],
  [BookUser, '여권 사진 파일은 몇 픽셀로 준비하면 되나요?'],
  [BriefcaseBusiness, '작은 가게를 임차하려고 해요. 표준계약서가 있나요?'],

  [House, '이사한 뒤 전입신고는 언제까지 해야 하나요?'],
  [ReceiptText, '지방세 납세증명서를 집에서 발급받을 수 있나요?'],
  [FileText, '전자문서지갑으로 증명서를 어떻게 보내요?'],

  [GraduationCap, '대학교 졸업증명서는 신청한 뒤 어디서 받아요?'],
  [House, '월세 계약을 하려는데 주택 임대차계약서 양식이 필요해요.'],
  [BookUser, '여권을 잃어버렸어요. 분실 신고는 어디서 하죠?'],

  [Landmark, '사업자등록증명은 누가 신청할 수 있나요?'],
  [Users, '가족관계증명서를 휴대폰으로 제출할 수 있나요?'],
  [Map, '건축물대장을 온라인으로 열람하면 비용이 드나요?'],

  [BookUser, '여권을 신청할 때 우편 수령도 같이 신청할 수 있나요?'],
  [ReceiptText, '국세 납세증명서를 발급받으려면 뭘 준비하나요?'],
  [House, '전입신고만 하면 확정일자도 자동으로 받나요?'],

  [FileText, '주민등록초본을 인터넷으로 떼면 수수료가 얼마인가요?'],
  [GraduationCap, '고등학교 성적증명서는 어디서 받을 수 있나요?'],
  [BookUser, '여권 수령할 때 기존 여권도 들고 가야 하나요?'],

  [ReceiptText, '지방세 세목별 과세증명서는 어떻게 신청하나요?'],
  [Users, '부모님이 제 가족관계증명서를 발급받을 수 있나요?'],
  [House, '인터넷으로 확정일자를 받으려면 어떤 파일이 필요해요?'],

  [BookUser, '성인 여권은 26면과 58면이 얼마씩인가요?'],
  [Car, '자동차등록원부 발급 수수료가 궁금해요.'],
  [Landmark, '회사가 전자증명서를 받을 수 있는지 어디서 확인하나요?'],
] as const
