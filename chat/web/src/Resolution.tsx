import { useContext, useState } from 'react'
import { Check, ChevronRight } from 'lucide-react'
import type { Resolution, Saving, Turn } from './model'
import { canResolve, savingsFor, validSheets } from './impact'
import { ActivityState, TravelState } from './ImpactPanel'
import { savingsLabel } from './carbon'
import { Modal } from './Panel'

export type Resolve = (turn: Turn, resolution: Resolution) => void

function SavingsCheck({ turn, save, close }: {
  turn: Turn; save: (items: Saving[]) => void; close: () => void
}) {
  const activity = useContext(ActivityState)
  const rows = savingsFor(turn, activity)
  const [items, change] = useState(() => rows.map(({ id, visit, pickup, revisit, paper }) => {
    const prior = turn.resolution?.resolved ? turn.resolution.savings.find(item => item.id === id) : undefined
    return {
      id, visit: visit && !!prior?.visit, pickup: pickup && !!prior?.pickup, revisit: revisit && !!prior?.revisit,
      paper: paper && !!prior?.paper, sheets: prior?.sheets ?? 1,
    }
  }))
  const selected = items.filter(item => item.visit || item.pickup || item.revisit || item.paper)
  const invalid = selected.some(item => item.paper && !validSheets(item.sheets))
  const toggle = (id: Saving['id'], field: 'visit' | 'paper' | 'pickup' | 'revisit') =>
    change(prev => prev.map(item => item.id === id ? { ...item, [field]: !item[field] } : item))
  return (
    <Modal title="실제로 줄인 게 있나요?" close={close}>
      <div className="saving-check">
        {rows.map(({ id, name, paper, pickup, revisit, visit }, index) => {
          const item = items[index]!
          return <fieldset key={id}>
            <legend>{name}</legend>
            {visit && <label>
              <input type="checkbox" checked={item.visit} onChange={() => toggle(id, 'visit')} />
              {id === 'renew' ? '신청하러 가는 왕복 1회를 줄였어요' : '방문 1회를 줄였어요'}
            </label>}
            {pickup && <label>
              <input type="checkbox" checked={item.pickup} onChange={() => toggle(id, 'pickup')} />
              우편으로 받아 수령 방문 1회를 줄였어요
            </label>}
            {revisit && <label>
              <input type="checkbox" checked={item.revisit} onChange={() => toggle(id, 'revisit')} />
              미리 준비해 서류 보완 재방문 1회를 피했어요
            </label>}
            {paper && <label>
              <input type="checkbox" checked={item.paper} onChange={() => toggle(id, 'paper')} />
              {id === 'family' || id === 'resident'
                ? '전자 제출로 출력 ' + (item.sheets || 1) + '장을 줄였어요'
                : pickup ? '전산 확인으로 서류 출력을 생략했어요' : '종이 서류 출력을 줄였어요'}
            </label>}
            {paper && item.paper && <label className="saving-sheets">
              줄인 A4 용지
              <input type="number" inputMode="numeric" min="1" max="999" step="1"
                aria-label={name + ' 출력 절감 장수'} aria-invalid={!validSheets(item.sheets)}
                value={Number.isNaN(item.sheets) ? '' : item.sheets}
                onChange={event => {
                  const sheets = event.target.valueAsNumber
                  change(prev => prev.map(entry => entry.id === id ? { ...entry, sheets } : entry))
                }} />장
            </label>}
            {item.paper && !validSheets(item.sheets) && <small role="alert">1~999장 사이의 정수를 입력해 주세요.</small>}
            {pickup && <small>신청 방문은 제외해요. 우편 수령은 개인 이동만 계산해요.</small>}
          </fieldset>
        })}
      </div>
      <div className="form-actions">
        <button className="soft" onClick={() => save([])}>해당 없어요</button>
        <button className="primary" disabled={!selected.length || invalid} onClick={() =>
          save(selected.map(item => ({ ...item, sheets: item.paper ? item.sheets : undefined })))}>절감 내역에 반영</button>
      </div>
    </Modal>
  )
}

export function ResolutionPrompt({ turn, resolve, overview }: {
  turn: Turn; resolve: Resolve; overview: () => void
}) {
  const activity = useContext(ActivityState)
  const [checking, check] = useState(false)
  const { breakdown } = useContext(TravelState)
  const [editing, edit] = useState(false)
  if (!canResolve(turn)) return null
  const previous = turn.resolution
  function finish(value: Resolution) {
    check(false)
    edit(false)
    resolve(turn, value)
  }
  function save(savings: Saving[]) {
    finish({ resolved: true, savings })
  }
  return (
    <>
      <div className="resolution" role="group" aria-label="문제 해결 여부">
        {previous && !editing ? <>
          <span role="status">{previous.resolved
            ? <><Check />해결했어요</>
            : '아직 해결되지 않았어요'}</span>
          {previous.resolved && previous.savings.length > 0 && (
            <button className="view-savings" onClick={overview} title="업무별 절감 내역 보기">
              {savingsLabel(breakdown, previous.savings)}<ChevronRight />
            </button>
          )}
          <button onClick={() => edit(true)}>변경</button>
        </> : <>
          <span>문제가 해결되었나요?</span>
          <button onClick={() => savingsFor(turn, activity).length ? check(true) : save([])}>네</button>
          <button onClick={() => finish({ resolved: false })}>아직이에요</button>
          {editing && <button onClick={() => edit(false)}>취소</button>}
        </>}
      </div>
      {checking && <SavingsCheck turn={turn} save={save} close={() => check(false)} />}
    </>
  )
}
