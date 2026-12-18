import { useContext, useEffect, useId, useRef, useState, useLayoutEffect } from 'react'
import { ActivityState, PlanImpact, RecordActivity, Savings, type Summary } from './ImpactPanel'
import { ArrowLeft, ArrowUpRight, Check, ChevronDown, ChevronRight, Leaf, Copy, FileImage, QrCode, Search } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { guides, type GuideId, type Task } from './steps'
import { checkPhotoFile } from './photo'
import { planSteps, recentPlan, searchPlans, type Plan, type Delivery } from './eco'
import type { Turn } from './model'
import './compact-steps.css'

function PhotoCheck() {
  const input = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const [result, setResult] = useState('')
  return (
    <div className="photo-check">
      <input type="file" hidden accept="image/jpeg,.jpg,.jpeg" ref={input}
        onChange={async event => {
          const file = event.currentTarget.files?.[0]
          if (!file) return
          event.currentTarget.value = ''
          const id = ++generation.current
          setResult('확인 중…')
          const outcome = await checkPhotoFile(file)
          if (generation.current === id) setResult(outcome)
        }} />
      <button className="soft" onClick={() => input.current?.click()}><FileImage />내 기기에서 사진 점검</button>
      <small>사진 저장·전송 없음</small>
      {result && <p role="status">{result}</p>}
    </div>
  )
}

function OfficialStep({ task, index }: { task: Task; index: number }) {
  const [view, setView] = useState<'qr' | 'detail' | null>(null)
  const [message, setMessage] = useState('')
  const id = useId()
  const row = useRef<HTMLLIElement>(null)
  const detailLabel = task.localPhoto ? '상세 안내 및 사진 점검' : '상세 안내'
  useLayoutEffect(() => {
    if (view) row.current?.scrollIntoView({ block: 'nearest' })
  }, [view])
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => setMessage(''), 2400)
    return () => window.clearTimeout(timer)
  }, [message])
  return (
    <li className="official-step" ref={row}>
      <span className="step-num" aria-hidden="true">{index + 1}</span>
      <a href={task.url} target="_blank" rel="noopener noreferrer">
        <span>{task.label}</span><ArrowUpRight aria-hidden="true" />
      </a>
      <div className="step-tools">
        <button title="QR 코드" aria-label={task.label + ' QR 코드'} aria-controls={id}
          aria-expanded={view === 'qr'} onClick={() => {
            setView(view === 'qr' ? null : 'qr')
          }}>
          <QrCode aria-hidden="true" />
        </button>
        <button title="링크 복사" aria-label={task.label + ' 링크 복사'} onClick={async () => {
          try {
            await navigator.clipboard.writeText(task.url)
            setMessage('복사됨')
          } catch {
            setMessage('링크를 직접 복사해 주세요.')
          }
        }}>
          {message === '복사됨' ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </button>
        <button title={detailLabel} aria-label={task.label + ' ' + detailLabel} aria-controls={id}
          aria-expanded={view === 'detail'} onClick={() => setView(view === 'detail' ? null : 'detail')}>
          <ChevronDown aria-hidden="true" />
        </button>
      </div>
      <div className="step-status" role="status">{message}</div>
      <div id={id} className="step-expanded" hidden={!view}>
        {view === 'qr' && (
          <div className="qr">
            <QRCodeSVG value={task.url} level="M" size={172} marginSize={4}
              title={task.label + ' 공식 페이지'} />
            <span>{new URL(task.url).hostname}</span>
          </div>
        )}
        <div hidden={view !== 'detail'}>
          <p>{task.detail}</p>
          {task.localPhoto && <PhotoCheck />}
        </div>
      </div>
    </li>
  )
}

export function Inquiry({ text }: { text: string }) {
  const [message, setMessage] = useState('')
  return (
    <div className="inquiry">
      <p>{text}</p>
      <button onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setMessage('복사했어요')
        } catch {
          setMessage('위 문장을 선택해 복사해 주세요')
        }
      }}>
        <Copy /><span aria-live="polite">{message || '제출처에 물어볼 문구 복사'}</span>
      </button>
    </div>
  )
}

function PrepareList({ tasks, notes }: { tasks: Task[]; notes: string[] }) {
  const [status, setStatus] = useState('')
  // Export only the built-in guide text and destinations, never the chat.
  const text = ['민원 준비 목록', ...notes,
    ...tasks.map((item, i) => [`${i+1}. ${item.label}`, item.detail, item.url].join('\n')),
  ].join('\n\n')
  return <button className="copy-checklist compact-copy" aria-label="준비 목록과 링크 복사" title="준비 목록과 링크 복사" onClick={async () => {
    try {
      await navigator.clipboard.writeText(text)
      setStatus('복사됨')
    } catch {
      setStatus('복사 권한을 확인해 주세요')
    }
  }}>{status === '복사됨' ? <Check /> : <Copy />}<span aria-live="polite">{status || '준비 목록 복사'}</span></button>
}

export function Instructions({ plan, showInquiry = true, inline = false }: { plan: Plan; showInquiry?: boolean; inline?: boolean }) {
  const record = useContext(RecordActivity)
  const activity = useContext(ActivityState)
  const documents = plan.ids.filter(id => id === 'family' || id === 'resident')
  const answers = documents.map(id => activity[id]?.delivery ?? 'unknown')
  const delivery: Delivery = answers.length > 0 && answers.every(item => item === answers[0])
    ? answers[0]! : 'unknown'
  const reported = activity.leaseDate?.reported ?? false
  const { tasks, notes, inquiry, hasDate } = planSteps(plan.ids, delivery, reported)
  const choices = [['unknown', '아직 몰라요'], ['digital', '받아요'], ['paper', '종이만 받아요']] as const
  return (
    <>
      {!inline && <PlanImpact plan={plan} delivery={delivery} reported={reported} />}
      {notes.map(note => <p className="route-note" key={note}>{note}</p>)}
      {inquiry && (
        <fieldset className="route-check">
          <legend>제출처에서 {documents.length === 2 ? '두 서류 모두 ' : ''}전자증명서로 받나요?</legend>
          <div>
            {choices.map(([value, label]) => (
              <button key={value} aria-pressed={delivery === value} onClick={() => {
                record({type:'delivery', ids:documents, value})
              }}>{label}</button>
            ))}
          </div>
          {delivery === 'unknown' ? (showInquiry && <Inquiry text={inquiry} />) :
            <p role="status">{delivery === 'paper'
              ? '발급일 기준과 필요한 항목을 먼저 확인하세요.'
              : '수령 방법은 전자문서지갑을 선택하세요.'}</p>}
        </fieldset>
      )}
      {hasDate && (
        <fieldset className="route-check">
          <legend>주택 임대차 신고 때 계약서를 내고 접수까지 마쳤나요?</legend>
          <div>
            <button aria-pressed={!reported} onClick={() => record({type:'reported', value:false})}>아직이거나 잘 몰라요</button>
            <button aria-pressed={reported} onClick={() => record({type:'reported', value:true})}>네, 접수됐어요</button>
          </div>
          <p role="status">{reported
            ? '계약서를 제출하고 신고가 접수됐다면 확정일자를 따로 신청할 필요가 없어요. 신고 처리 결과를 확인하세요.'
            : '전입신고만으로는 확정일자가 부여되지 않아요. 아래에서 임대차 신고 내역을 먼저 확인하세요.'}</p>
        </fieldset>
      )}
      {tasks.length > 0 && (
        <ol>
          {tasks.map((task, index) => <OfficialStep key={task.url} task={task} index={index} />)}
        </ol>
      )}
      {tasks.length > 0 && <PrepareList key={delivery + reported} tasks={tasks} notes={notes} />}
    </>
  )
}

const single = (id: GuideId): Plan => ({ title: guides[id].name, ids: [id] })

export function BeforeVisit({ initial, turns, savings }: {
  initial?: Plan; turns: Turn[]; savings: Summary
}) {
  const [active, open] = useState(initial)
  const [overview, setOverview] = useState(!initial)
  const [term, find] = useState('')
  const [selection, select] = useState<GuideId[]>()
  const { ids, presets } = searchPlans(term)
  const recent = recentPlan(turns)
  const plans = recent && !term
    ? [recent, ...presets.filter(p => !(p.ids.length === recent.ids.length && p.ids.every(id => recent.ids.includes(id))))]
    : presets
  const title = useRef<HTMLHeadingElement>(null)
  const picking = selection !== undefined
  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true })
    title.current?.closest('dialog')?.scrollTo(0, 0)
  }, [active, picking, overview])
  function choose(id: GuideId) {
    if (!selection) return open(single(id))
    select(selection.includes(id) ? selection.filter(s => s !== id) : [...selection, id])
  }
  function edit(next?: GuideId[]) {
    if (next) setOverview(false)
    find('')
    select(next)
    open(undefined)
  }
  if (active) return (
    <section className="guide">
      <div className="guide-nav">
        <button className="back" onClick={() => edit()}><ArrowLeft />{overview ? '내 절감 내역' : '전체 업무'}</button>
        <button onClick={() => edit(active.ids)}>{active.ids.length > 1 ? '업무 변경' : '다른 업무와 함께 보기'}</button>
      </div>
      <h3 ref={title} tabIndex={-1}>{active.title}</h3>
      {active.ids.length > 1 && <p className="selected-names">{active.ids.map(id => guides[id].name).join(' / ')}</p>}
      <Instructions plan={active} />
    </section>
  )
  const switcher = <div className="impact-switch" role="group" aria-label="탄소중립 도우미 메뉴">
    <button aria-pressed={overview} onClick={() => { edit(); setOverview(true) }}>내 절감 내역</button>
    <button aria-pressed={!overview} onClick={() => setOverview(false)}>업무별 안내</button>
  </div>
  if (overview) return <>{switcher}<Savings data={savings} open={open} browse={() => setOverview(false)} /></>
  return (
    <>{switcher}<section className="guide-home">
      {picking && <h3 ref={title} tabIndex={-1}>함께 볼 업무 선택</h3>}
      <label className="search">
        <Search />
        <input type="search" aria-label="업무 검색" value={term} onChange={e => find(e.target.value)}
          placeholder="업무 검색" />
      </label>
      {selection && selection.length > 0 && (
        <div className="picked">{selection.map(id =>
          <button key={id} onClick={() => choose(id)} aria-label={guides[id].name + ' 선택 해제'}>{guides[id].name} ×</button>
        )}</div>
      )}
      <div className="guide-list" key={picking ? 'select' : term}>
        {!picking && plans.length > 0 && (
          <>
            <h4>함께 처리하기</h4>
            {plans.map(plan => (
              <button key={plan.title} className="preset" onClick={() => open(plan)}>
                <Leaf /><span>{plan.title}</span><ChevronRight />
              </button>
            ))}
          </>
        )}
        {!!ids.length && !picking && <h4>업무별 안내</h4>}
        {ids.map(id => (
          <button key={id} onClick={() => choose(id)} aria-pressed={selection?.includes(id)}>
            {guides[id].name}
            {selection ? <span className="tick">{selection.includes(id) && <Check />}</span> : <ChevronRight />}
          </button>
        ))}
        {!ids.length && (picking || !plans.length) && <p>다른 단어로 찾아보세요.</p>}
      </div>
      <div className="guide-options">
        {selection ? (
          <>
            <button className="back" onClick={() => edit()}>취소</button>
            <button className="primary" disabled={!selection.length} onClick={() => {
              if (selection.length) open(selection.length === 1 ? single(selection[0]!) : { title: '함께 처리할 순서', ids: selection })
            }}>{selection.length ? selection.length + '개 업무 순서 보기' : '업무를 선택하세요'}</button>
          </>
        ) : <button className="soft" onClick={() => edit([])}>여러 업무 직접 고르기<ChevronRight /></button>}
      </div>
    </section></>
  )
}
