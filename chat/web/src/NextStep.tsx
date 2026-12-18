import { ArrowUpRight, ChevronDown } from 'lucide-react'
import { Inquiry, Instructions } from './BeforeVisit'
import type { benefitInfo, documentChecks, extraFor } from './nextStepData'
import './next-step.css'

function Benefit({ info }: { info: NonNullable<ReturnType<typeof benefitInfo>> }) {
  return (
    <div className="next-benefit">
      <strong>{info.points && '탄소중립포인트 · '}{info.name}</strong>
      <p>{info.detail}</p>
      <a href={info.url} target="_blank" rel="noopener noreferrer">{info.label} <ArrowUpRight /></a>
      {info.points && (
        <details>
          <summary>회원가입과 적립 한도 <ChevronDown /></summary>
          <p>
            가입 후 참여처 인정 실적에 한해 연간 합산 최대 7만 원입니다. 예산과 행사에 따라 달라져요.
            {' '}<a href="https://www.cpoint.or.kr/netzero/site/cntnts/CNTNTS_002.do"
              target="_blank" rel="noopener noreferrer">2026년 기본 단가 확인 <ArrowUpRight /></a>
          </p>
        </details>
      )}
    </div>
  )
}

function Documents({ checks }: { checks: ReturnType<typeof documentChecks> }) {
  const first = checks[0]!
  return (
    <details>
      <summary>
        <span>{first.document}{checks.length > 1 ? ` 등 ${checks.length}종` :
          first.count > 1 ? ` · 민원 ${first.count}건 공통` : ''} · 제출 생략 조건</span>
        <ChevronDown />
      </summary>
      <div className="next-docs">
        <p>행정정보 공동이용에 동의하고 담당자가 조회할 수 있을 때만 생략할 수 있어요.</p>
        {checks.map(({ document, services, count }) => (
          <div key={document}>
            {checks.length > 1 && <strong>{document}{count > 1 && ` · 민원 ${count}건 공통`}</strong>}
            {services.map(({ url, title, condition }) => (
              <p key={url + condition}>
                <a href={url} target="_blank" rel="noopener noreferrer">{title} <ArrowUpRight /></a>
                {' '}<span>{condition}</span>
              </p>
            ))}
          </div>
        ))}
        {checks.some(check => check.services.some(s => s.condition.includes('본인정보 제공 요구'))) &&
          <p>‘본인정보 제공 요구’는 본인이 해당 기관에 정보 제공을 따로 요청하는 절차예요.</p>}
      </div>
    </details>
  )
}

export function NextStep({ plan, checks, inquiry, benefit }: NonNullable<ReturnType<typeof extraFor>>) {
  return (
    <div className="next-step">
      {checks.length > 0 && <Documents checks={checks} />}
      {plan && (
        <div className="guide">
          <Instructions inline plan={plan} showInquiry={!inquiry} />
        </div>
      )}
      {inquiry && (plan || checks.length || benefit ? (
        <details>
          <summary>문의 문구 <ChevronDown /></summary>
          <Inquiry text={inquiry} />
        </details>
      ) : <Inquiry text={inquiry} />)}
      {benefit && <Benefit info={benefit} />}
    </div>
  )
}
