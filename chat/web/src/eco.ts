import { bundle } from './bundle.ts'
import { relatedGuides, guideIds, guides, type GuideId } from './steps.ts'
import type { Reply, Turn } from './model'

export type Plan = { title: string; ids: GuideId[] }

export const shortcuts: Plan[] = [
  { title: '등본과 가족관계증명서 종이 없이 내기', ids: ['resident', 'family'] },
  { title: '대학 졸업·성적증명서 함께 받기', ids: ['university', 'transcript'] },
  { title: '이사할 때 전입신고와 확정일자 챙기기', ids: ['leaseDate', 'move'] },
]

export function searchPlans(term: string) {
  const compact = (value: string) => value.replace(/[\s·]/g, '')
  const key = compact(term).replace(/탄소중립(?:도우미)?|방문전확인/g, '')
  const match = (value: string) => compact(value).includes(key)
  const ids = guideIds.filter(id => {
    const guide = guides[id]
    return [guide.name, guide.action, ...guide.tasks.map(t => t.label)].some(match)
  })
  return { ids, presets: shortcuts.filter(p => match(p.title) || p.ids.some(id => ids.includes(id))) }
}

// Reopen the latest model-selected bundle without mixing unrelated turns.
export function recentPlan(turns: Turn[]): Plan | undefined {
  const last = turns.at(-1)?.result
  const ids = last?.suggestion?.guides?.filter((id): id is GuideId => Object.hasOwn(guides, id))
  if (last?.status !== 'responded' || !ids || ids.length < 2) return
  return {title: ids.map(id => guides[id].name).join(' · '), ids}
}

// Manual QR access for cited services, independent of proactive help.
export function linkedPlan(reply: Reply, question: string): Plan | undefined {
  const ids = relatedGuides(reply, question)
  if (!ids.length) return
  return shortcuts.find(p => p.ids.length === ids.length && p.ids.every(id => ids.includes(id)))
    ?? { title: guides[ids[0]!].name, ids }
}

export type Delivery = 'unknown' | 'digital' | 'paper'

export function planSteps(ids: GuideId[], delivery: Delivery, reported: boolean) {
  const plan = bundle(ids)
  const hasDate = ids.includes('leaseDate')
  const hasMail = !!plan.inquiry
  const walletUrls = guides.wallet.tasks.map(step => step.url)
  const issueUrls = [guides.resident.tasks[1]!.url, guides.family.tasks[1]!.url]
  const duplicateUrls = guides.leaseDate.tasks.slice(1).map(step => step.url)
  // Apply answers to their own services only. Being able to apply online
  // does not imply remote pickup or electronic acceptance.
  const tasks = plan.tasks.filter(task => {
    if (hasDate && reported && duplicateUrls.includes(task.url)) return false
    if (hasMail && delivery === 'paper' && walletUrls.includes(task.url)) return false
    if (hasMail && delivery === 'digital' && task.url === walletUrls[0]) return false
    return true
  }).map(task => {
    if (hasDate && reported && task.url === guides.leaseDate.tasks[0]!.url) {
      return { ...task, label: '임대차 신고 처리 결과 확인', detail: '부동산거래관리시스템에서 해당 주택의 신고 내역을 확인하세요.' }
    }
    if (hasMail && delivery === 'paper' && issueUrls.includes(task.url)) {
      return { ...task, detail: '제출처에서 요구한 항목만 표시해 발급하세요. 제출 부수도 확인해 두세요.' }
    }
    return task
  })
  return { ...plan, tasks, hasDate }
}
