import { bundle } from './bundle.ts'
import { guides, relatedGuides, type GuideId } from './steps.ts'
import type { Turn } from './model'
import type { Delivery } from './eco'

// An online *application* alone does not imply a round trip saved. Each entry
// names the qualifying step and the condition for replacing a separate visit.
// The Government24 service records in civic.sqlite list internet and counter
// application for these certificates. Don't infer eligibility from a title.
const self = '본인이 온라인으로 신청해 방문 없이 발급받을 때'
const entitled = '신청 자격을 갖추고 온라인으로 발급받을 때'
const school = '해당 연도 기록을 본인이 온라인으로 발급받을 때'
const register = '방문 없이 온라인으로 열람하거나 발급받을 때'
const paperless = '온라인으로 발급받고 제출처가 전자증명서를 받아 줄 때'
const routes: Partial<Record<GuideId, [step: number, condition: string]>> = {
  resident: [1, paperless],
  family: [1, paperless],
  move: [0, '방문 대상이 아니어서 본인이 온라인으로 신고를 마칠 때'],
  leaseDate: [1, '별도 신청이 필요해 인터넷등기소에서 전자확정일자를 받을 때'],
  renew: [1, '신청과 수령에 각각 방문하던 경우예요. 온라인으로 신청해도 수령은 방문해야 해요.'],
  loss: [0, '분실 신고만 온라인으로 마칠 때예요. 재발급은 별도예요.'],
  birth: [0, '출생신고 후 별도로 방문할 지원 신청을 본인이 온라인으로 마칠 때'],
  schoolGraduation: [0, school], schoolTranscript: [0, school], schoolRecord: [0, school],
  equivalency: [0, self], military: [0, self], disability: [0, self],
  income: [0, self], nationalTax: [0, self], localTax: [0, self], assessedTax: [0, self],
  business: [0, self], suspended: [0, self], closed: [0, self], taxPayments: [0, self],
  vatBase: [0, self], exemptRevenue: [0, self],
  building: [0, register], land: [0, register], vehicle: [0, register],
  landUse: [0, entitled], landPrice: [0, entitled], oldRegister: [0, entitled],
  basicSupport: [0, entitled], singleParent: [0, entitled],
  farmland: [0, '이미 작성된 농지대장 등본을 본인이 온라인으로 발급받을 때'],
}

const destinations = new Map<string, GuideId>()
for (const id of Object.keys(routes) as GuideId[]) {
  const [index] = routes[id]!
  destinations.set(guides[id].tasks[index]!.url, id)
}

/** Recognize an eligible service link. Ignore guides, FAQs and status checks. */
export function activityForUrl(url: string): GuideId | undefined {
  const direct = destinations.get(url)
  if (direct) return direct
  let source: URL
  try { source = new URL(url) } catch { return }
  if (source.username || source.password ||
      !['https://www.gov.kr', 'https://m.gov.kr'].includes(source.origin) ||
      source.pathname !== '/mw/AA020InfoCappView.do') return
  const codes = source.searchParams.getAll('CappBizCD')
  if (codes.length !== 1 || !/^\d{11}$/.test(codes[0]!)) return
  return destinations.get('https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=' + codes[0])
}

/** Conditional comparison against one separate counter visit per service, never a completion receipt. */
export function impactFor(ids: readonly GuideId[]) {
  const unique = [...new Set(ids)].filter(id => typeof id === 'string' && Object.hasOwn(guides, id))
  const rows = unique.flatMap(id => {
    const route = routes[id]
    if (!route) return []
    return [{ id, name: guides[id].name, visit: true, paper: id === 'resident' || id === 'family', condition: route[1] }]
  })
  // A joint application also replaces some *different* links. Count only
  // duplicate URLs that are actually shared by the resulting instructions.
  const seen = new Set<string>()
  const shared = new Set<string>()
  for (const id of unique) for (const { url } of guides[id].tasks) {
    if (seen.has(url)) shared.add(url)
    seen.add(url)
  }
  const merged = bundle(unique).tasks.filter(task => shared.has(task.url)).length
  return { visits: rows.length, papers: rows.filter(row => row.paper).length, merged, rows }
}

// A checklist preference never creates a saving.
export type Activity = Partial<Record<GuideId, { delivery?: Delivery; reported?: boolean }>>
export type ImpactEvent =
  | { type: 'delivery'; ids: GuideId[]; value: Delivery }
  | { type: 'reported'; value: boolean }

export function nextActivity(current: Activity, event: ImpactEvent): Activity {
  if (event.type === 'reported') {
    return { ...current, leaseDate: { ...current.leaseDate, reported: event.value } }
  }
  const updated = { ...current }
  for (const id of event.ids) {
    if (id === 'resident' || id === 'family') updated[id] = { ...current[id], delivery: event.value }
  }
  return updated
}

export function canResolve({ result }: Turn) {
  return result.status === 'responded' && result.contextQuestion !== null &&
    (result.sources.length > 0 || result.laws.length > 0)
}

// Offer only actions grounded in the reply. Do not preselect any of them.
export function savingsFor(turn: Turn, activity: Activity = {}) {
  if (!canResolve(turn)) return []
  const { result, question } = turn
  const focused = /재\s*발급|갱신/.test(question) ? question : result.contextQuestion ?? question
  const ids = relatedGuides(result, focused)
  // The first application always requires a visit. Only postal collection
  // and a separate return with paperwork can be avoided.
  // https://www.passport.go.kr/home/kor/contents.do?menuPos=45
  const passport = ids.find(id => id === 'first' || id === 'minor')
  result.sources.forEach(({ url }, index) => {
    const id = activityForUrl(url)
    // Don't resurrect a conflicting route solely because it came first.
    if (id === 'renew' && (passport || ids.includes('passport'))) return
    if (id && (!index || result.suggestion?.guides?.includes(id))) ids.push(id)
  })
  const options = impactFor(ids).rows
    .filter(row => row.id !== 'leaseDate' || !activity.leaseDate?.reported)
    .map(({id, name}) => ({
      id, name, visit: true, pickup: false, revisit: false,
      // Actual omitted sheets are independent of the one-sheet online preview.
      paper: !['renew', 'loss', 'birth', 'leaseDate'].includes(id) && activity[id]?.delivery !== 'paper',
    }))
  if (passport) options.unshift({
    id: passport, name: guides[passport].name, visit: false, pickup: true, revisit: true, paper: true,
  })
  return options
}

export function validSheets(value: number) {
  return Number.isSafeInteger(value) && value > 0 && value <= 999
}

// Recompute from the user's current answers, so edits and chat deletion also undo
// savings. Checklist changes in another chat must not change past confirmations.
export function summaryFor(turns: readonly Turn[]) {
  const confirmed = new Map<GuideId, {
    id: GuideId; application: boolean; pickup: boolean; revisit: boolean; sheets: number
  }>()
  for (const turn of turns) {
    const { resolution } = turn
    if (resolution?.resolved !== true || !resolution.savings.length) continue
    for (const row of savingsFor(turn)) {
      const action = resolution.savings.find(item => item.id === row.id)
      if (!action) continue
      const prev = confirmed.get(row.id)
      const application = !!prev?.application || (row.visit && action.visit === true)
      const pickup = !!prev?.pickup || (row.pickup && action.pickup === true)
      const revisit = !!prev?.revisit || (row.revisit && action.revisit === true)
      // The earlier one-sheet checkbox existed only for these two certificates.
      const count = action.sheets ?? (row.id === 'resident' || row.id === 'family' ? 1 : 0)
      const sheets = Math.max(prev?.sheets ?? 0, row.paper && action.paper === true && validSheets(count) ? count : 0)
      if (application || pickup || revisit || sheets) {
        confirmed.set(row.id, { id: row.id, application, pickup, revisit, sheets })
      }
    }
  }
  const rows = [...confirmed.values()].map(row => ({
    ...row, name: guides[row.id].name, paper: row.sheets > 0, visit: row.application || row.pickup || row.revisit,
    trips: Number(row.application) + Number(row.pickup) + Number(row.revisit),
  }))
  return {
    rows, visits: rows.reduce((sum, row) => sum + row.trips, 0),
    papers: rows.reduce((sum, row) => sum + row.sheets, 0),
  }
}
