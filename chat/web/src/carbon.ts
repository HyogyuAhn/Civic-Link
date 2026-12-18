import { destination, type Destination, type Nearby } from './distance.ts'
import type { GuideId } from './steps'

// 환경부·한국환경보전원, 탄소중립 생활 실천 안내서 기업편, 부록 I (2024).
// CO₂ per km driven and per A4 sheet produced. Keep grams until display.
export const source = 'https://www.2050cnc.go.kr/storage/board/base/2025/04/02/BOARD_ATTACH_1743572257870.pdf#page=32'
export const vehicles = { '휘발유차': 190, '전기차': 94, '걷기·자전거': 0, '이동 제외': 0 }
export const sheetGrams = 5.18
export type Travel = {
  vehicle: keyof typeof vehicles; km?: number; together: boolean; nearby?: Nearby
  distances?: Partial<Record<Destination | GuideId, number>>
}
export const defaultTravel: Travel = { vehicle: '휘발유차', together: true }
type Counts = { rows: { id: GuideId; visit: boolean; trips?: number; sheets?: number; paper?: boolean }[]; papers: number }

export function carbonFor({ rows, papers }: Counts, travel: Travel) {
  const rate = vehicles[travel.vehicle]
  const portions = rows.map(() => ({ km: 0, partial: false, shared: false }))
  // Group only matching types of office. A second, separately confirmed
  // return to the same counter is still a different trip.
  const routes = new Map<string, number[]>()
  let combinable = false
  for (const [index, row] of rows.entries()) {
    if (!row.visit) continue
    const kind = destination(row.id)
    for (let trip = 0; trip < (row.trips ?? 1); trip++) {
      const key = (kind ?? row.id) + '-' + trip
      const group = routes.get(key)
      if (group && kind) combinable = true
      if (group && kind && travel.together) group.push(index)
      else routes.set(group ? key + '-' + index : key, [index])
    }
  }
  let missing = 0
  let km = 0
  for (const indices of routes.values()) {
    const id = rows[indices[0]!]!.id
    const kind = destination(id)
    const stop = kind && travel.nearby?.[kind]
    const value = stop?.roundTripKm ?? travel.distances?.[kind ?? id] ?? travel.km
    const known = value !== undefined && Number.isFinite(value) && value >= 0
    const distance = known ? Math.round(value * 100) / 100 : 0
    if (!known && rate > 0) missing++
    km += distance
    for (const index of indices) {
      const item = portions[index]!
      item.km += distance / indices.length
      item.partial ||= !known && rate > 0
      item.shared ||= indices.length > 1
    }
  }
  km = Math.round(km * 100) / 100
  const driving = km * rate
  const paper = papers * sheetGrams
  const trips = routes.size
  const partial = missing > 0
  const empty = partial && !papers && missing === trips
  const breakdown = portions.map(({ km, partial, shared }, index) => {
    const row = rows[index]!
    const sheets = row.sheets ?? Number(papers > 0 && !!row.paper)
    return { id: row.id, grams: km * rate + sheets * sheetGrams, partial, shared }
  })
  return {
    trips, km, driving, paper, grams: driving + paper, partial, empty,
    combinable, breakdown,
  }
}

// Reuse each service's share of the total, including joint visits and duplicate reports.
export function savingsLabel(breakdown: ReturnType<typeof carbonFor>['breakdown'], selected: {id: GuideId}[]) {
  const rows = breakdown.filter(row => selected.some(item => item.id === row.id))
  const missing = rows.filter(row => row.partial)
  if (missing.length) {
    const kind = missing.length === 1 && destination(missing[0]!.id)
    return (kind === 'passport' ? '여권 접수처' : kind === 'center' ? '주민센터' : '왕복') + ' 거리 확인'
  }
  if (!rows.length) return '절감 내역 보기'
  return '예상 절감 ' + mass(rows.reduce((sum, row) => sum + row.grams, 0)).label + ' CO₂'
}

export function mass(grams: number) {
  const kg = grams >= 1000
  const amount = (kg ? grams / 1000 : grams).toLocaleString('ko-KR', {
    maximumFractionDigits: kg || grams < 100 ? 2 : 1,
  })
  return { amount, unit: kg ? 'kg' : 'g', label: amount + (kg ? ' kg' : ' g') }
}
