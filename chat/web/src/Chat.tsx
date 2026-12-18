import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  ArrowUpRight,
  Check,
  Copy,
  ExternalLink,
  CircleAlert,
  ChevronDown,
  ChevronRight,
  QrCode,
  Search,
  Lightbulb,
  Square,
} from 'lucide-react'
import { Mascot, type MascotMotion } from './Mascot'
import { stages, type Chat, type Reply, type Source, type Stage, type Turn } from './model'
import { NextStep } from './NextStep'
import { extraFor, references } from './nextStepData'
import { Modal } from './Panel'
import { ResolutionPrompt, type Resolve } from './Resolution'
import { Answer } from './Answer'
import { previewText } from './answerFormat'
import { examples } from './examples'

function hasCustomDraft(draft: string) {
  return !!draft.trim() && !examples.some(([, text]) => draft === text)
}

type ExampleProps = { fill: (value: string) => void; draft: string }

export function ExampleSearch({ fill, draft }: ExampleProps) {
  const [term, find] = useState('')
  const normalize = (s: string) => s.replace(/\s/g, '')
  const results = examples.filter(([, text]) => normalize(text).includes(normalize(term)))
  const editing = hasCustomDraft(draft)
  return (
    <>
      <label className="search">
        <Search />
        <input autoFocus aria-label="예시 검색" value={term} onChange={e => find(e.target.value)}
          placeholder="여권, 등본, 계약서 등으로 검색" />
      </label>
      {editing && <p>작성 중인 내용을 지운 뒤 예시를 선택할 수 있어요.</p>}
      {!results.length && <p>다른 단어로 찾아보세요.</p>}
      <div className="example-results">
        {results.map(([Icon, text]) => (
          <button className="row" key={text} disabled={editing} onClick={() => fill(text)}>
            <Icon />{text}
          </button>
        ))}
      </div>
    </>
  )
}

export function Welcome({ learn }: { learn: () => void }) {
  return (
    <section className="welcome">
      <button className="ieumi" onClick={learn} title="종이 없이 등본 보내기 예시"
        aria-label="종이 없이 등본 보내기 예시를 입력창에 넣기">
        <Mascot motion="welcome" />
      </button>
      <h1>어떤 민원을 도와드릴까요?</h1>
    </section>
  )
}

type ComposerProps = {
  draft: string
  change: (s: string) => void
  send: (question: string) => void
  busy: boolean
  stop: () => void
  focus: number
  browse: () => void
  waiting: boolean
  followUp: boolean
}

export function Composer({ draft, change, send, busy, stop, focus, browse, waiting, followUp }: ComposerProps) {
  const box = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (focus || window.matchMedia('(pointer: fine)').matches)
      box.current?.focus({ preventScroll: true })
  }, [focus])
  useLayoutEffect(() => {
    const area = box.current!
    area.style.height = 'auto'
    area.style.height = area.scrollHeight + 'px'
  }, [draft])
  return (
    <form
      className="composer"
      onSubmit={(event) => {
        event.preventDefault()
        if (!busy) send(draft)
      }}
    >
      <textarea
        aria-label="민원 질문"
        ref={box}
        rows={1}
        maxLength={2000}
        value={draft}
        placeholder={waiting ? '이음이에게 답해주세요' : followUp ? '어디에서 막히셨나요?' : '궁금한 내용을 적어 주세요'}
        onChange={(event) => change(event.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
            e.preventDefault()
            if (!busy) send(draft)
          }
        }}
      />
      <div className="tools">
        <button type="button" className="hint" onClick={browse}><Lightbulb />질문 예시</button>
        {draft.length > 1800 && <small>{draft.length} / 2000</small>}
        {busy ? (
          <button key="stop" type="button" aria-label="응답 중지" className="send" onClick={stop}>
            <Square fill="currentColor" className="stop" />
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            aria-label="질문 보내기"
            className="send"
            disabled={!draft.trim()}
          >
            <ArrowUpRight strokeWidth={2.1} />
          </button>
        )}
      </div>
    </form>
  )
}

function Links({ sources }: { sources: Source[] }) {
  return (
    <div className="links">
      {sources.map((s) => (
        <a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">
          <ExternalLink />
          <span>
            {/^https:\/\/(?:www|m)\.gov\.kr\//.test(s.url) && !s.title.includes('정부24') && '정부24 · '}
            {s.title}
          </span>
        </a>
      ))}
    </div>
  )
}

function CopyButton({ text }: { text: string }) {
  const [status, setStatus] = useState('')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <button
      aria-label={status || '답변 복사'}
      title={status || '답변 복사'}
      className="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setStatus('복사했어요')
        } catch {
          setStatus('직접 선택해 복사해 주세요')
        }
        clearTimeout(timer.current)
        timer.current = window.setTimeout(() => setStatus(''), 2000)
      }}
    >
      {!status ? <Copy /> : status === '복사했어요' ? <Check /> : <CircleAlert />}
      {status && <span role="status">{status}</span>}
    </button>
  )
}

function ReplyResources({ turn }: { turn: Turn }) {
  const [expanded, expand] = useState(false)
  const [open, show] = useState(false)
  const id = useId()
  const extra = useMemo(() => extraFor(turn), [turn])
  const { sources, laws, count } = useMemo(() => references(turn.result), [turn.result])
  if (!count && !extra) return null
  const first = sources[0] ?? laws[0]
  const facts = first?.facts && Object.entries(first.facts)
  const label = extra?.plan ? '신청 방법과 QR' : extra?.checks.length ? '제출 서류 확인' :
    extra?.benefit ? '혜택 확인' : '문의 문구 보기'
  return (
    <div className="resources">
      <div className="resource-row">
        {first && <div className="source-group">
          <button className="show-sources" aria-expanded={expanded} aria-controls={id}
            onClick={() => expand(!expanded)}>
            출처 {count}개<ChevronDown />
          </button>
          <div id={id} className="citations" hidden={!expanded}>
            {sources.length > 0 && <Links sources={sources} />}
            {!!facts?.length && (
              <dl>
                {facts.map(([key, value]) => (
                  <div key={key}><dt>{key}</dt><dd>{value}</dd></div>
                ))}
              </dl>
            )}
            {laws.length > 0 && <>
              {sources.length > 0 && <h4>관련 법령</h4>}
              <Links sources={laws} />
            </>}
          </div>
        </div>}
        {extra && (
          <button className="extra-button" aria-haspopup="dialog" onClick={() => show(true)}>
            {extra.plan && <QrCode />}{label}<ChevronRight />
          </button>
        )}
      </div>
      {open && extra && (
        <Modal title={label} close={() => show(false)}>
          <NextStep {...extra} />
        </Modal>
      )}
    </div>
  )
}

function replyOptions({ status, sessionId, options }: Reply) {
  if (status !== 'responded' && !(status === 'waiting_for_user' && sessionId)) return
  if (!Array.isArray(options) || options.length < 1 || options.length > 4) return
  if (new Set(options).size !== options.length) return
  if (options.every((s) => typeof s === 'string' && s.trim() && Array.from(s).length <= 40))
    return options
}

function ReplyBody({ text, motion, children }: {
  text: string; motion: MascotMotion; children: ReactNode
}) {
  return (
    <section className="answer">
      <div className="byline">
        <Mascot motion={motion} />
        <span className="author">이음이</span>
        <CopyButton text={text} />
      </div>
      <div className="reply-text">
        <div className="prose"><Answer text={text} /></div>
      </div>
      {children}
    </section>
  )
}

type ThreadProps = {
  chat?: Chat
  pending: string
  stage: Stage
  preview: string
  completed: string
  hasDraft: boolean
  choose: (answer: string, turn: Turn) => void
  resolve: Resolve
  overview: () => void
}

export function Conversation({
  chat, pending, stage, preview, completed, hasDraft, choose, resolve, overview,
}: ThreadProps) {
  const scroll = useRef<HTMLDivElement>(null)
  const latest = chat?.turns.at(-1)
  const visible = useMemo(() => previewText(preview), [preview])
  useLayoutEffect(() => {
    const parent = scroll.current!
    const last = parent.querySelector<HTMLElement>('.turn:last-child')
    if (!last) return
    // Keep the beginning of a long answer visible. Manual scrolling always wins.
    const top = last.getBoundingClientRect().top - parent.getBoundingClientRect().top + parent.scrollTop
    const questionHeight = last.firstElementChild?.clientHeight ?? 0
    const limit = Math.max(0, top - 16 + Math.max(0, questionHeight - 110))
    const follow = () => {
      parent.scrollTop = Math.min(limit, parent.scrollHeight - parent.clientHeight)
    }
    follow()
    const observer = new ResizeObserver(follow)
    observer.observe(parent.firstElementChild!)
    const release = () => observer.disconnect()
    parent.addEventListener('wheel', release, { passive: true })
    parent.addEventListener('touchmove', release, { passive: true })
    parent.addEventListener('pointerdown', release)
    parent.addEventListener('keydown', release)
    return () => {
      observer.disconnect()
      parent.removeEventListener('wheel', release)
      parent.removeEventListener('touchmove', release)
      parent.removeEventListener('pointerdown', release)
      parent.removeEventListener('keydown', release)
    }
  }, [chat?.id, latest?.id, pending])
  return (
    <div className="thread" ref={scroll}>
      <div className="column" role="log" aria-label="민원 대화" aria-live="polite">
        {chat?.turns.map((turn) => {
          const { question, result, id } = turn
          const options = !pending && turn === latest && replyOptions(result)
          let motion: MascotMotion = 'idle'
          if (!pending && turn === latest) {
            if (result.status === 'waiting_for_user') motion = 'asking'
            else if (completed === id) motion = 'done'
          }
          return (
            <article className="turn" key={id}>
              <p className="question">{question}</p>
              <ReplyBody text={result.answer} motion={motion}>
                <ReplyResources turn={turn} />
                {options && (
                  <div
                    className="reply-options"
                    role="group"
                    aria-label={result.status === 'responded' ? '후속 질문 선택' : '답변 선택'}
                  >
                    {options.map((option) => (
                      <button
                        type="button"
                        key={option}
                        disabled={hasDraft}
                        title={hasDraft ? '작성 중인 답변을 지우면 선택할 수 있어요.' : undefined}
                        onClick={() => choose(option, turn)}
                      >
                        {option}
                      </button>
                    ))}
                  </div>
                )}
                <ResolutionPrompt turn={turn} resolve={resolve} overview={overview} />
              </ReplyBody>
            </article>
          )
        })}
        {pending && (
          <article className="turn pending">
            <p className="question">{pending}</p>
            <section className="answer" aria-busy={!!visible}>
              <div className="byline">
                <Mascot motion={visible ? 'speaking' : stages[stage].motion} />
                이음이
              </div>
              {visible ? (
                <div className="prose streaming" aria-hidden="true">
                  <Answer text={visible} streaming />
                </div>
              ) : (
                <p className="waiting" role="status" aria-atomic="true">
                  {stages[stage].label}
                </p>
              )}
            </section>
          </article>
        )}
      </div>
    </div>
  )
}
