import benefits from './benefits.json' with { type: 'json' }
import { guides, type GuideId } from './steps.ts'
import { linkedPlan } from './eco.ts'
import type { Reply, Source, Suggestion, Turn } from './model'

// The model chooses IDs. Destinations and eligibility text belong to the catalog.
export function suggestedPlan(keys?: string[]) {
  if (!Array.isArray(keys)) return
  const ids = [...new Set(keys)].filter((id): id is GuideId =>
    typeof id === 'string' && Object.hasOwn(guides, id))
  if (!ids.length) return
  const seen = new Set<string>()
  const shared = new Set<string>()
  for (const id of ids) {
    for (const task of guides[id].tasks) {
      if (seen.has(task.url)) shared.add(task.url)
      seen.add(task.url)
    }
  }
  const names = ids.filter(id => id !== 'wallet' || (!ids.includes('resident') && !ids.includes('family')))
  return { ids, title: names.map(id => guides[id].name).join(', '), shared: shared.size }
}

export function benefitInfo(key?: string) {
  if (typeof key !== 'string' || !Object.hasOwn(benefits, key)) return
  const info = benefits[key as keyof typeof benefits]
  const points = ['phone', 'recycle', 'bike', 'receipt'].includes(key)
  return { ...info, points }
}

export function documentChecks(items: Suggestion['omissions']) {
  if (!Array.isArray(items)) return []
  return items.flatMap(item => {
    if (!item?.document || !Array.isArray(item.services)) return []
    const services = item.services.flatMap(service => {
      if (!service?.title || !service.condition || typeof service.url !== 'string') return []
      // Keep only the official service number, including for mobile and tracking links.
      const code = /^https:\/\/(?:www|m)\.gov\.kr\/mw\/AA020InfoCappView\.do\?CappBizCD=(\d{11})(?:&|$)/.exec(service.url)?.[1]
      return code ? [{ ...service, url: 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=' + code }] : []
    })
    return services.length
      ? [{ document: item.document, services, count: new Set(services.map(service => service.url)).size }]
      : []
  })
}

export function extraFor({ result, question }: Turn) {
  if (result.status !== 'responded' || result.contextQuestion === null) return
  const suggestion = result.suggestion
  const plan = suggestedPlan(suggestion?.guides) ?? linkedPlan(result, result.contextQuestion ?? question)
  const checks = documentChecks(suggestion?.omissions)
  const inquiry = typeof suggestion?.inquiry === 'string' ? suggestion.inquiry.trim() : ''
  const benefit = benefitInfo(suggestion?.benefit)
  if (plan || checks.length || inquiry || benefit) return { plan, checks, inquiry, benefit }
}

export function references({ sources, laws }: Reply) {
  const seen = new Set<string>()
  const distinct = (items: Source[]) => items.filter(({ url }) => {
    if (seen.has(url)) return false
    seen.add(url)
    return true
  })
  return { sources: distinct(sources), laws: distinct(laws), count: seen.size }
}
