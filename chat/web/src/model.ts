import type { GuideId } from './steps'
import type { MascotMotion } from './Mascot'

export type Source = { title: string; url: string; facts?: Record<string, string> }
export type Suggestion = {
  guides?: string[]
  benefit?: string
  inquiry?: string
  omissions?: { document: string; services: { title: string; url: string; condition: string }[] }[]
}
export type Reply = {
  answer: string
  /** A focused request for future turns, or null to omit this exchange from context. */
  contextQuestion?: string | null
  suggestion?: Suggestion
  title?: string
  sources: Source[]
  laws: Source[]
  status: 'responded' | 'waiting_for_user' | 'needs_information'
  sessionId?: string | null
  options?: string[]
  steps: { tool: 'search' | 'graph'; count: number; candidates: number }[]
}
// Local user feedback belongs to a turn, never the generated answer or its history.
export type Saving = { id: GuideId; visit: boolean; paper: boolean; sheets?: number; pickup?: boolean; revisit?: boolean }
export type Resolution = { resolved: false } | { resolved: true; savings: Saving[] }
export type Turn = { id: string; question: string; result: Reply; resolution?: Resolution }
export type Chat = { id: string; turns: Turn[] }
/** Keep the first resolved task as the title, even when a chat began with small talk. */
export function chatTitle(chat: Chat) {
  let topic = ''
  let fallback = '이음이와 대화'
  for (const { result } of chat.turns) {
    if (!result.title) continue
    if (result.status === 'responded' && result.sources.length > 0) return result.title
    if (result.status === 'waiting_for_user' || result.steps.length) topic = result.title
    fallback = result.title
  }
  return topic || fallback
}
export type Panel =
  | '이용 안내'
  | '설정'
  | '대화 검색'
  | '질문 예시'
  | '탄소중립 도우미'
  | '대화 삭제'
export type Theme = 'system' | 'light' | 'dark'
export const stages = {
  queued: { label: '앞선 대화를 마무리하고 있어요', motion: 'thinking' },
  prepare: { label: '질문을 확인하고 있어요', motion: 'thinking' },
  intent: { label: '어떤 도움이 필요한지 살펴보고 있어요', motion: 'thinking' },
  dialogue: { label: '이음이가 답하고 있어요', motion: 'speaking' },
  search: { label: '민원 안내문을 찾고 있어요', motion: 'search' },
  index: { label: '이 기기에 저장된 민원 자료를 열고 있어요', motion: 'folder' },
  match: { label: '질문과 관련된 안내문과 법령을 찾고 있어요', motion: 'search' },
  rerank: { label: '질문과 관련이 높은 자료를 고르고 있어요', motion: 'compare' },
  review: { label: '빠진 내용을 다른 검색어로 다시 찾고 있어요', motion: 'search' },
  resume: { label: '알려 주신 조건에 맞춰 다시 찾고 있어요', motion: 'search' },
  graph: { label: '민원 안내 원문을 읽고 있어요', motion: 'compare' },
  law: { label: '안내문에 연결된 법령을 확인하고 있어요', motion: 'law' },
  office: { label: '신청을 받는 기관을 확인하고 있어요', motion: 'compare' },
  form: { label: '계약서 양식과 첨부파일을 확인하고 있어요', motion: 'folder' },
  paperwork: { label: '신청할 때 필요한 서류를 정리하고 있어요', motion: 'writing' },
  photo: { label: '여권 사진 규격을 확인하고 있어요', motion: 'camera' },
  fees: { label: '발급 방법별 수수료를 확인하고 있어요', motion: 'fees' },
  submit: { label: '전자증명서를 보낼 수 있는 조건을 확인하고 있어요', motion: 'send' },
  online: { label: '온라인으로 신청할 수 있는지 확인하고 있어요', motion: 'send' },
  carbon: { label: '방문이나 인쇄를 줄일 방법을 살펴보고 있어요', motion: 'eco' },
  clarify: { label: '더 필요한 정보가 있는지 확인하고 있어요', motion: 'asking' },
  repair: { label: '답변과 근거가 맞는지 다시 확인하고 있어요', motion: 'compare' },
  compare: { label: '안내문에서 질문에 맞는 내용을 확인하고 있어요', motion: 'compare' },
  check: { label: '답변과 출처를 확인하고 있어요', motion: 'compare' },
  answer: { label: '이음이가 답변을 준비하고 있어요', motion: 'writing' },
} satisfies Record<string, { label: string; motion: MascotMotion }>
export type Stage = keyof typeof stages

function isStage(value: unknown): value is Stage {
  return typeof value === 'string' && Object.hasOwn(stages, value)
}

export class ChatError extends Error {
  code: string
  constructor(code: string, detail: string) {
    super(detail)
    this.code = code
  }
}

const fallback = '연결이 끊겼어요. 앱을 열고 다시 보내 주세요.'

async function post(path: string, body: unknown, signal?: AbortSignal) {
  return fetch('/api/' + path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: signal ? 'application/x-ndjson' : 'application/json',
    },
    body: JSON.stringify(body),
    signal,
  })
}

export function forget(chat: Chat) {
  const sessionId = chat.turns.at(-1)?.result.sessionId
  if (sessionId) void post('forget', { sessionId }).catch(() => {})
}

// Repeated citations move to the end, keeping the most recent occurrence.
function sourceTopics(turns: Turn[]) {
  const topics = new Set<string>()
  for (const { result } of turns) {
    for (const { title } of result.sources) {
      const topic = Array.from(title.trim()).slice(0, 100).join('').trimEnd()
      if (!topic) continue
      topics.delete(topic)
      topics.add(topic)
    }
  }
  return Array.from(topics).slice(-12)
}

export async function ask(
  question: string,
  transcript: Turn[],
  signal: AbortSignal,
  progress: (stage: Stage) => void,
  preview?: (text: string) => void,
): Promise<Reply> {
  const sessionId = transcript.at(-1)?.result.sessionId
  const turns = transcript.filter(t => t.result.contextQuestion !== null)
  const userMessage = (t: Turn) => ({ role: 'user', content: t.result.contextQuestion ?? t.question })
  // Preserve the last sourced turn across short acknowledgments without growing the request.
  const recent = turns.slice(-2)
  if (turns.length > 2 && recent.every((t) => !t.result.sources.length && !t.result.suggestion)) {
    for (let i = turns.length - 3; i >= 0; i--) {
      const topic = turns[i]!
      if (topic.result.sources.length || topic.result.suggestion) {
        recent[0] = topic
        break
      }
    }
  }
  // Older requests can identify a shared errand, but never become evidence.
  const earlier = turns.slice(-5, -2).filter(t => !recent.includes(t))
  const history = [...earlier.map(userMessage), ...recent.flatMap((t) => [
    userMessage(t),
    { role: 'assistant', content: previousAnswer(t.result) },
  ])]
  const topics = sourceTopics(turns)
  const response = await post(
    'chat',
    { question, history, topics: topics.length ? topics : undefined, sessionId },
    signal,
  )
  if (!response.ok) {
    const result = await response.json()
    throw new ChatError(result.code, result.detail || fallback)
  }
  if (!response.body) throw new Error(fallback)
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let pending = ''
  let partial = ''
  try {
    while (true) {
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      pending += decoder.decode(value, { stream: !done })
      const lines = pending.split('\n')
      pending = done ? '' : lines.pop()!
      for (const line of lines) {
        if (!line.trim()) continue
        signal.throwIfAborted()
        const row = JSON.parse(line)
        if (row.type === 'result') return row
        if (row.type === 'error') throw new ChatError(row.code, row.detail || fallback)
        if (row.type === 'progress' && isStage(row.stage)) progress(row.stage)
        if (row.type === 'reset') {
          partial = ''
          preview?.('')
        }
        if (row.type === 'delta' && typeof row.text === 'string' && row.text) {
          partial += row.text
          preview?.(partial)
        }
      }
      if (done) throw new Error(fallback)
    }
  } finally {
    reader.releaseLock()
  }
}

function previousAnswer(reply: Reply) {
  const s = reply.suggestion
  if (!s) return reply.answer
  const shown = [...(s.guides ?? []), s.benefit, s.inquiry && '문의 문구',
    ...(s.omissions ?? []).map(o => o.document)].filter(Boolean)
  return shown.length ? `[이미 제안한 항목 ${shown.join(', ')}]\n${reply.answer}`.slice(0, 8000) : reply.answer
}
