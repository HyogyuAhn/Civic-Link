import type { GuideId } from './steps'

type Office = [name: string, latitude: number, longitude: number, source?: string]
export type Directory = {
  center: Office[]
  passport: Office[]
  district: Office[]
  publicCenters?: Office[]
  publicOffices?: Office[]
}
export type Point = Pick<GeolocationCoordinates, 'latitude' | 'longitude' | 'accuracy'>
export const roadDestinations = ['center', 'passport'] as const
export type Destination = typeof roadDestinations[number]
type Stop = { name: string; approximate: boolean }
type Candidate = Stop & { kind: Destination; coordinate: [longitude: number, latitude: number] }
type RoadStop = Stop & { roundTripKm: number }
export type Nearby = Partial<Record<Destination, RoadStop>> & { centers?: RoadStop[] }

// A distance reference never establishes which office has jurisdiction.
export function destination(id: GuideId): Destination | undefined {
  switch (id) {
    case 'first': case 'minor': case 'renew': case 'loss': return 'passport'
    case 'move': case 'resident': case 'family': case 'assessedTax': case 'localTax':
    case 'basicSupport': case 'disability': case 'oldRegister': case 'singleParent':
      return 'center'
  }
}

const rad = Math.PI / 180
function distance([longitude, latitude]: [number, number], [, lat, lon]: Office) {
  const a = Math.sin((lat - latitude) * rad / 2) ** 2 +
    Math.cos(latitude * rad) * Math.cos(lat * rad) * Math.sin((lon - longitude) * rad / 2) ** 2
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)))
}

// Shortlist on the same coarse grid sent to the router. Straight-line distances
// are only used for ordering and do not enter the emissions calculation.
// One consented lookup serves future tasks in this tab, even before the first
// task is confirmed. Only the presentation depends on the current task.
export function roadRequest(point: Point, offices: Directory, kinds: readonly Destination[] = roadDestinations) {
  const { latitude, longitude, accuracy } = point
  if (![latitude, longitude, accuracy].every(Number.isFinite) || accuracy < 0 || accuracy > 1000 ||
      latitude < 33 || latitude > 38.7 || longitude < 124 || longitude > 132) return
  const origin: [number, number] = [Math.round(longitude * 1000) / 1000, Math.round(latitude * 1000) / 1000]
  const candidates: Candidate[] = []
  for (const kind of new Set(kinds)) {
    const list = kind === 'center'
      ? [...offices.center, ...(offices.publicCenters ?? [])]
      : [...offices.passport, ...(offices.publicOffices ?? []), ...offices.district]
    const nearest = list.map(office => ({ office, km: distance(origin, office) }))
      .filter(entry => entry.km <= (kind === 'center' ? 25 : 70))
      .sort((a, b) => a.km - b.km).slice(0, 3)
    for (const { office } of nearest) {
      const [name, lat, lon] = office
      candidates.push({
        name, kind, approximate: kind === 'passport' && offices.district.includes(office),
        coordinate: [Number(lon.toFixed(5)), Number(lat.toFixed(5))],
      })
    }
  }
  if (!candidates.length) return
  return { candidates, payload: { origin, offices: candidates.map(entry => entry.coordinate) } }
}

export function selectRoads(candidates: Candidate[], routes: unknown): Nearby {
  const nearby: Nearby = {}
  if (!Array.isArray(routes) || routes.length !== candidates.length) return nearby
  const centers: RoadStop[] = []
  candidates.forEach(({ kind, approximate, name }, index) => {
    const route = routes[index]
    if (!route || ![route.outbound, route.inbound].every(m => Number.isFinite(m) && m > 0 && m <= 1_000_000)) return
    const roundTripKm = (route.outbound + route.inbound) / 1000
    const stop = { name, approximate, roundTripKm }
    if (kind === 'center') centers.push(stop)
    if (roundTripKm < (nearby[kind]?.roundTripKm ?? Infinity)) nearby[kind] = stop
  })
  centers.sort((a, b) => a.roundTripKm - b.roundTripKm)
  for (const stop of [...centers, nearby.passport]) {
    if (stop) stop.roundTripKm = Math.round(stop.roundTripKm * 100) / 100
  }
  if (centers.length > 1) nearby.centers = centers
  return nearby
}

// The app uses Referrer-Policy: no-referrer. With mode "same-origin",
// WebKit can send Origin: null on POST. Use the same fetch mode as chat.
export async function fetchRoads(lookup: NonNullable<ReturnType<typeof roadRequest>>, signal: AbortSignal) {
  const response = await fetch('/api/road-distance', {
    method: 'POST', mode: 'cors', credentials: 'omit', redirect: 'error', cache: 'no-store', signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ consent: true, origin: lookup.payload.origin, offices: lookup.payload.offices }),
  })
  if (response.status === 403) return { error: '앱에서 요청을 거부했어요. Civic Link에서 새 탭을 열어 주세요.' }
  if (response.status === 429) return { error: '요청이 많아요. 잠시 후 다시 조회해 주세요.' }
  if (!response.ok) return { error: '도로 조회 서비스에 연결하지 못했어요. 왕복 거리를 직접 입력할 수 있어요.' }
  const nearby = selectRoads(lookup.candidates, (await response.json()).routes)
  if (!Object.keys(nearby).length) return { error: '왕복 가능한 도로 경로를 찾지 못했어요. 거리를 직접 입력해 주세요.' }
  return { nearby }
}
