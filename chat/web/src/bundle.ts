import { guides, type GuideId, type Task } from './steps.ts'

function submissionInquiry(ids: Set<GuideId>) {
  const resident = ids.has('resident')
  const family = ids.has('family')
  if (!resident && !family && !ids.has('wallet')) return
  const subject = resident
    ? '주민등록등본과 초본 중 어떤 서류가 필요한지 알려 주실 수 있을까요? ' +
      (family ? '해당 서류와 가족관계증명서를' : '해당 서류를')
    : family ? '가족관계증명서를' : '요청하신 증명서를'
  return `안녕하세요. ${subject} 전자문서지갑으로 보내도 될까요? 가능하다면 받는 기관의 정확한 이름을 알려 주세요.`
}

export function bundle(ids: GuideId[]): { tasks: Task[]; notes: string[]; inquiry?: string } {
  const selected = new Set(ids)
  const notes: string[] = []
  const steps = new Map<string, Task>()
  function add(task: Task) {
    if (!steps.has(task.url)) steps.set(task.url, task)
  }
  const inquiry = submissionInquiry(selected)
  if (inquiry) {
    // Check the recipient before issuing anything. Only the listed documents
    // are covered by this route, even if other services are selected too.
    const [recipient, send] = guides.wallet.tasks
    add(recipient!)
    for (const id of ['resident', 'family'] as const) {
      if (selected.delete(id)) add(guides[id].tasks[1]!)
    }
    selected.delete('wallet')
    add(send!)
  }
  if (selected.has('university') && selected.has('transcript')) {
    // The two guides share the campus lookup and the combined application.
    for (const task of guides.university.tasks) {
      if (guides.transcript.tasks.includes(task)) add(task)
    }
    selected.delete('university')
    selected.delete('transcript')
    notes.push('먼저 학교에서 두 증명서를 온라인으로 발급하는지 확인하세요. 정부24에서 함께 신청하면 방문 수령해야 해요.')
  }
  if (selected.has('leaseDate') && (selected.has('lease') || selected.has('move'))) {
    // The lease version of the shared reporting step also includes its deadline.
    if (selected.delete('lease')) guides.lease.tasks.forEach(add)
    guides.leaseDate.tasks.forEach(add)
    selected.delete('leaseDate')
  }
  if (selected.has('schoolGraduation') && selected.has('schoolTranscript')) {
    add(guides.schoolGraduation.tasks[0]!)
    add(guides.schoolTranscript.tasks[0]!)
    notes.push('졸업증명서와 성적증명서는 온라인 발급이 가능한 졸업 연도가 달라요.')
  }
  for (const id of selected) guides[id].tasks.forEach(add)
  return { tasks: [...steps.values()], notes, ...(inquiry && { inquiry }) }
}
