import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ChevronRight,
  CircleHelp,
  Leaf,
  ShieldCheck,
  Moon,
  PanelLeft,
  Search,
  Settings as Gear,
  SquarePen,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { Composer, Conversation, Welcome, ExampleSearch } from './Chat'
import { carbon } from './examples'
import { BeforeVisit } from './BeforeVisit'
import { ActivityState, RecordActivity, TravelState } from './ImpactPanel'
import { carbonFor, defaultTravel, mass } from './carbon'
import { nextActivity, summaryFor } from './impact'
import type { Plan } from './eco'
import { Help, Modal, SearchChats, Settings } from './Panel'
import {
  ask, chatTitle, ChatError, forget, type Chat, type Panel, type Stage, type Theme, type Turn,
} from './model'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './style.css'

function App() {
  const [chats, setChats] = useState<Chat[]>([])
  const [activity, record] = useReducer(nextActivity, {})
  const [travel, changeTravel] = useState(defaultTravel)
  const savings = useMemo(() => summaryFor(
    chats.flatMap(chat => chat.turns),
  ), [chats])
  const estimate = useMemo(() => carbonFor(savings, travel), [savings, travel])
  const [id, setId] = useState('')
  const chat = chats.find((c) => c.id === id)
  const [panel, setPanel] = useState<Panel>()
  const [target, setTarget] = useState('')
  const [theme, setTheme] = useState<Theme>('system')
  const [night, setNight] = useState(() => matchMedia('(prefers-color-scheme:dark)').matches)
  const dark = theme === 'system' ? night : theme === 'dark'
  const [large, setLarge] = useState(false)
  const [mobile, setMobile] = useState(() => window.innerWidth <= 820)
  const [sidebar, showSidebar] = useState(!mobile)
  const [draft, setDraft] = useState('')
  const [focus, setFocus] = useState(0)
  const [pending, setPending] = useState('')
  const [stage, setStage] = useState<Stage>('prepare')
  const [guide, setGuide] = useState<Plan>()
  const [preview, setPreview] = useState('')
  const [completed, setCompleted] = useState('')
  const [error, setError] = useState<ChatError>()
  const failedQuestion = useRef('')
  const [updateAvailable, setUpdateAvailable] = useState(false)
  const probe = useRef<AbortController | null>(null)
  const request = useRef<AbortController | null>(null)
  const busy = !!pending
  const drawer = useRef<HTMLElement>(null)
  const returnFocus = useRef<HTMLButtonElement>(null)
  const started = !!chat || !!pending

  useEffect(() => {
    // A tab can outlive the desktop process. Never reload it in the background.
    const script = document.querySelector('script[type="module"][src^="/assets/index-"]')?.getAttribute('src')
    function checkApp() {
      if (document.hidden) return
      probe.current?.abort()
      probe.current = new AbortController()
      const { signal } = probe.current
      const init = { signal, cache: 'no-store', mode: 'same-origin', redirect: 'error' } as const
      if (!script) return
      fetch('/index.html', init).then(async (r) => {
        if (!r.ok) return
        const next = (await r.text()).match(/<script\b[^>]*\bsrc=["'](\/assets\/index-[\w-]+\.js)["']/)?.[1]
        if (next && !signal.aborted) setUpdateAvailable(next !== script)
      }).catch(() => {})
    }
    function restore(event: PageTransitionEvent) {
      if (event.persisted) checkApp()
    }
    checkApp()
    window.addEventListener('pageshow', restore)
    document.addEventListener('visibilitychange', checkApp)
    const media = matchMedia('(max-width: 820px)')
    const mode = matchMedia('(prefers-color-scheme: dark)')
    function resize() {
      setMobile(media.matches)
      showSidebar(!media.matches)
    }
    function change() {
      setNight(mode.matches)
    }
    media.addEventListener('change', resize)
    mode.addEventListener('change', change)
    return () => {
      probe.current?.abort()
      window.removeEventListener('pageshow', restore)
      document.removeEventListener('visibilitychange', checkApp)
      media.removeEventListener('change', resize)
      mode.removeEventListener('change', change)
    }
  }, [])
  useEffect(() => {
    if (mobile && sidebar) drawer.current?.querySelector('button')?.focus()
  }, [mobile, sidebar])
  function closeMobile() {
    if (mobile) {
      showSidebar(false)
      requestAnimationFrame(() => returnFocus.current?.focus())
    }
  }
  function open(which: Panel) {
    if (mobile) showSidebar(false)
    setPanel(which)
  }
  function cancel() {
    request.current?.abort()
    request.current = null
    setPending('')
    setPreview('')
    setCompleted('')
  }
  function go(next = '') {
    cancel()
    setId(next)
    setPanel(undefined)
    setDraft('')
    setError(undefined)
    if (mobile) showSidebar(false)
    setFocus((v) => v + 1)
  }
  async function send(text: string, replyTo?: Turn) {
    const question = text.trim()
    if (!question || request.current || busy) return
    if (replyTo && (draft || replyTo !== chat?.turns.at(-1))) return
    const controller = new AbortController()
    request.current = controller
    setPanel(undefined)
    setError(undefined)
    setDraft('')
    setPreview('')
    setCompleted('')
    setStage('prepare')
    setPending(question)
    const thread = chat ?? { id: crypto.randomUUID(), turns: [] }
    try {
      const result = await ask(question, thread.turns, controller.signal, (nextStage) => {
        if (!controller.signal.aborted) setStage(nextStage)
      }, (text) => {
        if (!controller.signal.aborted) setPreview(text)
      })
      if (controller.signal.aborted) return
      const turn = { id: crypto.randomUUID(), question, result }
      setChats((prev) => {
        const current = prev.find((c) => c.id === thread.id) ?? thread
        return [
          { ...current, turns: [...current.turns, turn] },
          ...prev.filter((c) => c.id !== thread.id),
        ]
      })
      setId(thread.id)
      setCompleted(turn.id)
    } catch (e) {
      if (controller.signal.aborted) return
      setDraft((old) => old || question)
      const issue =
        e instanceof ChatError ? e : new ChatError('network', '연결을 확인하고 다시 보내 주세요.')
      failedQuestion.current = question
      setError(issue)
    } finally {
      if (request.current === controller) {
        request.current = null
        setPreview('')
        setPending('')
      }
    }
  }
  function prepare(plan?: Plan) {
    setGuide(plan)
    open('탄소중립 도우미')
  }
  const mac = /Mac|iPhone|iPad/.test(navigator.platform)
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (panel || document.querySelector('dialog[open]') || event.isComposing || event.altKey || !(mac ? event.metaKey : event.ctrlKey)) return
      if (event.code === 'KeyK' && !event.shiftKey) {
        event.preventDefault()
        open('대화 검색')
      } else if (event.code === 'KeyO' && event.shiftKey && !busy && !draft) {
        event.preventDefault()
        go()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [panel, mobile, busy, draft, mac])
  function fill(text: string) {
    setPanel(undefined)
    setDraft(text)
    setFocus(v => v + 1)
  }
  function learn() {
    setPanel(undefined)
    setDraft((old) => old.trim() ? old : carbon)
    setFocus((v) => v + 1)
  }
  return (
    <TravelState.Provider value={{ travel, change: changeTravel, breakdown: estimate.breakdown }}>
    <ActivityState.Provider value={activity}><RecordActivity.Provider value={record}>
    <div
      data-theme={dark ? 'dark' : 'light'}
      className={'app' + (large ? ' large' : '')}
      onKeyDown={(e) => {
        if (!panel && e.key === 'Escape' && mobile && sidebar) closeMobile()
      }}
    >
      {sidebar && (
        <>
          {mobile && (
            <button className="backdrop" tabIndex={-1} aria-label="메뉴 닫기" onClick={closeMobile} />
          )}
          <aside ref={drawer} aria-label="대화 메뉴">
            <div className="brand">
              <button className="product" aria-label="Civic Link 홈" onClick={() => go()}>
                <img src="/mark.svg" alt="" />
                Civic Link
              </button>
              <button
                className="icon"
                aria-label="사이드바 접기"
                title="사이드바 접기"
                onClick={() => (mobile ? closeMobile() : showSidebar(false))}
              >
                <PanelLeft />
              </button>
            </div>
            <nav>
              <button className="row" onClick={() => go()} title={mac ? '새 대화 (⌘⇧O)' : '새 대화 (Ctrl Shift O)'}>
                <SquarePen />새 대화
              </button>
              <button className="row" onClick={() => open('대화 검색')} title={mac ? '대화 검색 (⌘K)' : '대화 검색 (Ctrl K)'}>
                <Search />대화 검색
              </button>
              <button className="row visit impact-entry" onClick={() => prepare()} title="내 절감 내역과 업무별 안내">
                <Leaf /><span>탄소중립 도우미
                  <small>{estimate.empty ? '방문 ' + estimate.trips + '회 · CO₂ 계산하기' :
                    (estimate.partial ? '부분 추정 ' : '예상 절감 ') + mass(estimate.grams).label + ' CO₂'}</small>
                </span>
              </button>
            </nav>
            {chats.length > 0 && <h3>최근 대화</h3>}
            <div className="history">
              {chats.map((c) => (
                <div key={c.id} className={'item' + (c.id === id ? ' active' : '')}>
                  <button className="row" onClick={() => go(c.id)} title={chatTitle(c)}>
                    <span>{chatTitle(c)}</span>
                  </button>
                  <button
                    className="icon"
                    aria-label="대화 삭제"
                    onClick={() => {
                      setTarget(c.id)
                      open('대화 삭제')
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
            </div>
            <div className="bottom">
              <button className="row" onClick={() => open('이용 안내')}>
                <CircleHelp />
                이용 안내
              </button>
              <button className="row" onClick={() => open('설정')}>
                <Gear />
                설정
              </button>
            </div>
          </aside>
        </>
      )}
      <main inert={sidebar && mobile} className={started ? 'started' : 'landing'}>
        <header className="bar">
          {!sidebar && (
            <button
              ref={returnFocus}
              className="icon"
              aria-label="메뉴 열기"
              onClick={() => showSidebar(true)}
            >
              <PanelLeft />
            </button>
          )}
          <span>{chat ? chatTitle(chat) : sidebar ? '' : 'Civic Link'}</span>
          {!sidebar && (
            <button className="icon visit" onClick={() => prepare()} aria-label="탄소중립 도우미" title="탄소중립 도우미">
              <Leaf />
            </button>
          )}
          {started && (
            <button aria-label="새 대화 만들기" title="새 대화" className="icon" onClick={() => go()}>
              <SquarePen />
            </button>
          )}
          <button
            className="icon"
            aria-label={dark ? '밝은 화면' : '어두운 화면'}
            title={dark ? '밝은 화면' : '어두운 화면'}
            onClick={() => setTheme(dark ? 'light' : 'dark')}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
        </header>
        <div className="workspace">
          {started ? (
            <Conversation
              chat={chat}
              pending={pending}
              stage={stage}
              preview={preview}
              completed={completed}
              hasDraft={!!draft}
              choose={send}
              overview={() => prepare()}
              resolve={(turn, resolution) => {
                setChats(prev => prev.map(c => c.id !== id ? c : {
                  ...c, turns: c.turns.map(t => t.id === turn.id ? { ...t, resolution } : t),
                }))
                if (resolution?.resolved === false) setFocus(v => v + 1)
              }}
            />
          ) : (
            <Welcome learn={learn} />
          )}
          <div className="dock column">
            {updateAvailable && (
              <div className="access-note" role="status">
                <span>새 버전이 있어요. 새로고침하면 이 탭의 모든 대화와 입력 내용이 사라져요.</span>
                <button type="button" disabled={busy} onClick={() => window.location.reload()}>
                  새로고침 <ChevronRight />
                </button>
              </div>
            )}
            {error && (
              <div className="error" role="alert">
                <span>{error.message}</span>
                {['busy', 'format', 'connection', 'reply', 'network'].includes(error.code) &&
                  draft && draft === failedQuestion.current && (
                    <button type="button" disabled={busy} onClick={() => send(draft)}>다시 보내기</button>
                  )}
                <button className="icon" aria-label="오류 닫기" onClick={() => setError(undefined)}>
                  <X />
                </button>
              </div>
            )}
            <Composer
              browse={() => open('질문 예시')}
              draft={draft}
              change={setDraft}
              send={send}
              busy={busy}
              focus={focus}
              followUp={chat?.turns.at(-1)?.resolution?.resolved === false}
              waiting={chat?.turns.at(-1)?.result.status === 'waiting_for_user'}
              stop={() => {
                if (pending) setDraft((old) => old || pending)
                cancel()
                setFocus((v) => v + 1)
              }}
            />
          </div>
        </div>
        <footer><ShieldCheck />주민등록번호 등 개인정보는 입력하지 마세요.</footer>
      </main>
      {panel && (
        <Modal key={panel} title={panel} close={() => setPanel(undefined)}>
          {panel === '질문 예시' && <ExampleSearch fill={fill} draft={draft} />}
          {panel === '이용 안내' && <Help learn={learn} />}
          {panel === '설정' && (
            <Settings {...{ theme, setTheme, large, setLarge }} />
          )}
          {panel === '대화 검색' && <SearchChats chats={chats} go={go} />}
          {panel === '탄소중립 도우미' && <BeforeVisit initial={guide} turns={chat?.turns ?? []} savings={savings} />}
          {panel === '대화 삭제' && (
            <>
              <p>이 대화를 삭제할까요?</p>
              <div className="form-actions">
                <button className="soft" onClick={() => setPanel(undefined)}>
                  취소
                </button>
                <button
                  className="primary danger"
                  onClick={() => {
                    const current = chats.find((c) => c.id === target)
                    if (current) forget(current)
                    setChats((prev) => prev.filter((c) => c.id !== target))
                    if (target === id) go()
                    setPanel(undefined)
                  }}
                >
                  삭제하기
                </button>
              </div>
            </>
          )}
        </Modal>
      )}
    </div>
    </RecordActivity.Provider></ActivityState.Provider>
    </TravelState.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
