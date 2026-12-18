import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { MessageSquare, Search, X } from 'lucide-react'
import { chatTitle, type Chat, type Theme } from './model'
import { Mascot } from './Mascot'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const titleId = useId()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="panel">
        <header>
          <h2 id={titleId}>{title}</h2>
          <button className="icon" aria-label="닫기" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function SearchChats({ chats, go }: { chats: Chat[]; go: (id: string) => void }) {
  const [term, setTerm] = useState('')
  const matches = chats.filter((c) =>
    chatTitle(c).includes(term.trim()) ||
    c.turns.some((t) => (t.question + ' ' + t.result.answer).includes(term.trim())),
  )
  return (
    <>
      <label className="search">
        <Search />
        <input
          aria-label="검색어"
          autoFocus
          placeholder="질문이나 답변을 검색하세요"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      {!!matches.length ? (
        matches.map((c) => (
          <button className="row" key={c.id} onClick={() => go(c.id)}>
            <MessageSquare />
            <span>{chatTitle(c)}</span>
          </button>
        ))
      ) : (
        <p>{chats.length ? '일치하는 대화가 없어요.' : '아직 대화가 없어요.'}</p>
      )}
    </>
  )
}

export function Help({ learn }: { learn: () => void }) {
  return (
    <>
      <div className="intro">
        <Mascot motion="welcome" />
        <p>안녕하세요, 이음이예요. 필요한 서류가 무엇인지, 집에서 해결할 수 있는지 함께 알아봐요.</p>
      </div>
      <h3>어떻게 물어보나요?</h3>
      <p>
        “주민등록등본을 집에서 발급받을 수 있나요?”처럼 편하게 적어 주세요. 이어서 “대리 신청은요?” 하고
        물어보셔도 돼요.
      </p>
      <h3>민원을 신청할 수도 있나요?</h3>
      <p>
        이곳은 시연용 민원 안내 서비스예요. 보관한 자료가 현재 절차와 다를 수 있어요. 실제 발급과 최신
        요건은 답변에 연결된 공식 사이트에서 확인해 주세요.
      </p>
      <h3>방문이나 출력을 줄일 수 있나요?</h3>
      <p>답변 아래에서 신청 방법과 QR을 확인하세요. 직접 줄인 방문·출력만 선택하면 탄소 절감량을 추정해요. 왕복 거리는 직접 입력하거나 위치 전송에 동의한 뒤 조회할 수 있어요.</p>
      <h3>대화는 어디에 남나요?</h3>
      <p>
        이 탭을 새로고침하면 대화가 사라져요. 확인 질문을 이어가기 위해 기기에 임시로 보관한
        내용은 5분 후 만료돼요.
      </p>
      <p>
        민원 자료 검색과 답변 생성은 이 기기에서 처리해요. 개인정보는 입력하지
        마세요.
      </p>
      <button className="primary" onClick={learn}>
        종이 없이 등본 보내기 예시 보기
      </button>
    </>
  )
}

export function Settings({
  theme,
  setTheme,
  large,
  setLarge,
}: {
  theme: Theme
  setTheme: (v: Theme) => void
  large: boolean
  setLarge: (v: boolean) => void
}) {
  return (
    <>
      <label className="option">
        화면 테마
        <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)}>
          <option value="system">기기 설정</option>
          <option value="light">밝게</option>
          <option value="dark">어둡게</option>
        </select>
      </label>
      <label className="option">
        대화 글자 크게 보기
        <input type="checkbox" checked={large} onChange={(e) => setLarge(e.target.checked)} />
      </label>
      <p>
        Enter로 보내고 Shift + Enter로 줄을 바꿔요. 질문 예시를 고르면 보내기 전에 내용을 수정할 수
        있어요.
      </p>
      <a className="license" href="/licenses.txt" target="_blank" rel="noopener noreferrer">
        오픈소스 이용 고지
      </a>
    </>
  )
}
