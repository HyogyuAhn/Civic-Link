import { createContext, useContext, type Dispatch, type SetStateAction } from 'react'
import { ArrowRight, ArrowUpRight, ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react'
import { impactFor, type Activity, type ImpactEvent, type summaryFor } from './impact'
import { carbonFor, defaultTravel, mass, sheetGrams, source, vehicles, type Travel } from './carbon'
import type { Plan, Delivery } from './eco'
import { destination, roadDestinations } from './distance'
import { NearbyOffice } from './NearbyOffice'
import './impact.css'

export const RecordActivity = createContext<Dispatch<ImpactEvent>>(() => {})
export const ActivityState = createContext<Activity>({})
export const TravelState = createContext<{
  travel: Travel; change: Dispatch<SetStateAction<Travel>>
  breakdown: ReturnType<typeof carbonFor>['breakdown']
}>({
  travel: defaultTravel, change: () => {}, breakdown: [],
})
export type Summary = ReturnType<typeof summaryFor>

export function PlanImpact({ plan, delivery, reported }: { plan: Plan; delivery: Delivery; reported: boolean }) {
  const { travel } = useContext(TravelState)
  const activity = useContext(ActivityState)
  const { visits, rows } = impactFor(plan.ids.filter(id => !reported || id !== 'leaseDate'))
  if (!visits) return null
  const canSkip = (row: typeof rows[number]) =>
    row.paper && delivery !== 'paper' && activity[row.id]?.delivery !== 'paper'
  const { grams, partial, trips } = carbonFor({rows, papers: 0}, travel)
  return (
    <details className="plan-impact">
      <summary>{partial ? '온라인 처리 시 방문 ' + trips + '회 절약' :
        '온라인 처리 시 약 ' + mass(grams).label + ' CO₂ 절감'} <ChevronDown /></summary>
      {rows.map(row => <p key={row.id}>{rows.length > 1 && <b>{row.name} · </b>}
        {row.paper && !canSkip(row) ? '온라인 발급 후 종이로 제출' : row.condition}</p>)}
    </details>
  )
}

function Settings({ data }: { data: Summary }) {
  const { travel, change } = useContext(TravelState)
  const { vehicle, together, nearby } = travel
  const { driving, paper, km, combinable } = carbonFor(data, travel)
  const drivingRate = vehicles[vehicle]
  const manual = new Map<keyof NonNullable<Travel['distances']>, string>()
  for (const row of data.rows) {
    if (!row.visit) continue
    const kind = destination(row.id)
    if (kind && nearby?.[kind]) continue
    manual.set(kind ?? row.id, kind === 'center' ? '주민센터' : kind === 'passport' ? '여권 접수처' : row.name)
  }
  if (!data.visits && !nearby?.center) manual.set('center', '주민센터')
  const distanceField = drivingRate > 0 && [...manual].map(([key, name]) =>
    <label key={key} className="manual-distance">
      {name} 왕복 거리
      <span><input type="number" inputMode="decimal" min="0" max="2000" step="any"
        aria-label={manual.size === 1 ? '왕복 거리' : name + ' 왕복 거리'}
        value={travel.distances?.[key] ?? ''} onChange={e => {
          const n = e.target.valueAsNumber
          const distance = Number.isFinite(n) ? Math.min(2000, Math.max(0, n)) : undefined
          change(current => ({...current, distances: {...current.distances, [key]: distance}}))
        }} /> km</span>
    </label>)
  return <>
    {data.visits > 0 && distanceField}
    {combinable && <label className="shared-trip">
      <input type="checkbox" checked={together} onChange={e => change({...travel, together:e.target.checked})} />
      같은 곳은 한 번에 방문
    </label>}
    <details className="carbon-settings">
      <summary>
        <SlidersHorizontal />
        {vehicle}{drivingRate > 0 && (km > 0 ? ' · 총 ' + km + ' km' : !data.visits && manual.size ? ' · 거리 직접 입력' : ' · 계산 기준')}
        <ChevronDown />
      </summary>
      <div className="carbon-fields">
        <label>이동 수단
          <select value={vehicle} onChange={e => change({...travel, vehicle:e.target.value as Travel['vehicle']})}>
            {Object.keys(vehicles).map(key => <option key={key}>{key}</option>)}
          </select>
        </label>
        {!data.visits && distanceField}
        <div className="carbon-calc">
          {drivingRate > 0 && km > 0 && <p>왕복 {km} km × {drivingRate} g/km <span>= {mass(driving).label}</span></p>}
          {data.papers > 0 && <p>A4 {data.papers}장 × {sheetGrams} g = {mass(paper).label}</p>}
          <a href={source} target="_blank" rel="noopener noreferrer">환경부 산정 기준 <ArrowUpRight /></a>
        </div>
      </div>
    </details>
  </>
}

type SavingsProps = { data: Summary; open: (plan: Plan) => void; browse: () => void }

export function Savings({ data, open, browse }: SavingsProps) {
  const { travel, change } = useContext(TravelState)
  const { papers, rows } = data
  const { grams, trips, partial, empty, km, breakdown } = carbonFor(data, travel)
  const kinds = !rows.length ? roadDestinations :
    [...new Set(rows.flatMap(row => row.visit ? destination(row.id) ?? [] : []))]
  const { amount, unit } = mass(grams)
  return (
    <section className="savings" aria-label="탄소 절감 내역">
      <div className="carbon-total">
        <h3>{empty ? '줄인 방문 횟수' : '예상 탄소 절감량'}</h3>
        <div className="carbon-figure" aria-live="polite" aria-atomic="true">
          {empty ? <>왕복 <strong>{trips}</strong>회<small>거리 확인 후 CO₂ 계산</small></> : <>
            <strong>{amount}</strong> {unit} CO₂
            {partial && <small>{km > 0 ? '일부 거리 미포함' : '종이만 반영'}</small>}
          </>}
        </div>
        {rows.some(row => row.pickup) && <p className="route-basis">우편 수령은 개인 이동만 계산해요. 배송 배출은 제외돼요.</p>}
        {!!vehicles[travel.vehicle] && travel.nearby?.center && rows.some(row => row.id === 'move' && row.visit) &&
          <p className="route-basis">실제 전입신고 관할과 다를 수 있어요.</p>}
        {kinds.length > 0 && vehicles[travel.vehicle] > 0 && <NearbyOffice key={kinds.join(',')} kinds={kinds} nearby={travel.nearby}
          update={nearby => change(current => ({ ...current, nearby }))} />}
        {(kinds.length === 0 || !vehicles[travel.vehicle]) && travel.nearby &&
          <button className="soft" onClick={() => change({...travel, nearby:undefined})}>위치 해제</button>}
        <Settings data={data} />
        {!rows.length && <p className="no-savings">답변에서 직접 확인한 절감 내역만 합산해요.</p>}
      </div>
      {!rows.length ? (
        <button className="carbon-start" onClick={browse}>민원 찾아보기 <ArrowRight /></button>
      ) : <>
        {!empty && (trips > 0 || papers > 0) && <div className="carbon-breakdown">
          {trips > 0 && <span>방문 <b>{trips}회</b></span>}
          {papers > 0 && <span>종이 <b>{papers}장</b></span>}
        </div>}
        <div className="impact-items">
          {rows.map((row, index) => {
            const estimate = breakdown[index]!
            const actions = [
              row.application && (row.id === 'renew' ? '신청 방문' : '방문'),
              row.pickup && '우편 수령', row.revisit && '서류 보완 재방문',
              row.paper && '출력 ' + row.sheets + '장',
              estimate.shared && '이동분 나눔',
              estimate.partial && row.paper && '이동분 제외',
            ].filter(Boolean)
            return <button key={row.id} onClick={() => open({ title:row.name, ids:[row.id] })}>
              <span>{row.name}<small>{actions.join(' · ')}</small></span>
              <b>{estimate.partial && !row.paper ? '거리 필요' : mass(estimate.grams).label}</b>
              <ChevronRight />
            </button>
          })}
        </div>
        {rows.length > 1 && <button className="primary" onClick={() =>
          open({title:'한 번에 준비하기', ids:rows.map(row => row.id)})}>
          한 번에 준비하기 <ArrowRight />
        </button>}
      </>}
    </section>
  )
}
