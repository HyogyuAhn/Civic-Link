import { useEffect, useRef, useState } from 'react'
import { LocateFixed, MapPin, RefreshCw, X } from 'lucide-react'
import officeFile from './offices.json?url'
import { fetchRoads, roadRequest, type Destination, type Directory, type Nearby } from './distance'

function currentLocation() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false, timeout: 10000, maximumAge: 60000,
    })
  })
}

export function NearbyOffice({ kinds, nearby, update }: {
  kinds: readonly Destination[]; nearby?: Nearby; update: (nearby?: Nearby) => void
}) {
  const [consent, ask] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const stops = kinds.flatMap(kind => {
    const stop = nearby?.[kind]
    return stop ? [{ kind, stop }] : []
  })
  const measured = stops.length > 0
  const missing = nearby && kinds.find(kind => !nearby[kind])
  const label = nearby ? '도로 거리 다시 계산' : '도로 거리 계산'

  function reset() {
    request.current?.abort()
    request.current = null
    ask(false)
    setBusy(false)
    setError('')
  }

  async function locate() {
    if (request.current) return
    ask(false)
    if (!navigator.geolocation) {
      setError('위치를 사용할 수 없어요. 왕복 거리를 직접 입력해 주세요.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    const { signal } = controller
    setBusy(true)
    try {
      const [position, directory] = await Promise.all([
        currentLocation(),
        fetch(officeFile, { mode:'same-origin', credentials:'omit', redirect:'error', signal }).then(async response => {
          if (!response.ok) throw new Error()
          return await response.json() as Directory
        }),
      ])
      if (signal.aborted) return
      const lookup = roadRequest(position.coords, directory)
      if (!lookup) {
        setError(position.coords.accuracy > 1000
          ? '위치 오차가 1km를 넘어요. 위치를 다시 확인하거나 왕복 거리를 입력해 주세요.'
          : '가까운 기관을 찾지 못했어요. 왕복 거리를 직접 입력해 주세요.')
        return
      }
      const result = await fetchRoads(lookup, signal)
      if (signal.aborted) return
      // Replace both distances together. Never mix trips from different origins.
      if (result.nearby) update(result.nearby)
      setError(result.error ?? '')
    } catch (err) {
      if (signal.aborted) return
      const code = (err as GeolocationPositionError)?.code
      if (code === 1) setError('위치 권한이 꺼져 있어요. 왕복 거리를 직접 입력할 수 있어요.')
      else if (code === 2) setError('기기에서 위치를 찾지 못했어요. 위치 서비스를 확인해 주세요.')
      else if (code === 3) setError('위치 확인 시간이 초과됐어요. 다시 조회해 주세요.')
      else setError('앱과 연결되지 않았어요. Civic Link가 실행 중인지 확인해 주세요.')
    } finally {
      if (!signal.aborted) {
        request.current = null
        setBusy(false)
      }
    }
  }

  return (
    <div className="nearby">
      <div className="location-row">
        {measured && <div className="nearby-stops">
          {stops.map(({ kind, stop }) => (
            <div key={kind}><MapPin />
              {kind === 'center' && nearby?.centers ? (
                <select aria-label="거리 계산 기준 주민센터" disabled={busy}
                  value={nearby.centers.indexOf(stop)}
                  onChange={event => {
                    const center = nearby.centers?.[Number(event.target.value)]
                    if (center) update({ ...nearby, center })
                  }}>
                  {nearby.centers.map((office,index) => (
                    <option key={index} value={index}>{office.name} · 도로 왕복 {office.roundTripKm} km</option>
                  ))}
                </select>
              ) : <span>{stop.name}{stop.approximate && ' 인근'} · <span className="geo-distance">도로 왕복 {stop.roundTripKm} km</span></span>}
            </div>
          ))}
        </div>}
        {!consent && !busy && <button className="locate" onClick={() => { setError(''); ask(true) }}
          aria-label={label} title={label}>
          {nearby ? <><RefreshCw />{missing && label}</> : <><LocateFixed />{label}</>}
        </button>}
        {busy && <><span role="status">도로 거리 확인 중…</span><button onClick={reset}>취소</button></>}
        {nearby && <button title="위치 해제" aria-label="위치 해제" onClick={() => { reset(); update() }}>
          <X />
        </button>}
      </div>
      {consent && <div className="road-consent">
        OSRM에 약 100m 단위의 내 위치와 주민센터·여권 접수처 후보 좌표를 함께 보내요.{' '}
        <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noopener noreferrer">조회 기록은 운영사에 남아요.</a>
        <div className="location-row">
          <button className="locate" onClick={locate}>동의하고 조회</button>
          <button onClick={reset}>취소</button>
        </div>
      </div>}
      <div role="status">{error
        ? (measured ? '다시 조회하지 못해 이전 거리를 유지했어요.' : error)
        : missing && !busy && !consent &&
          (missing === 'passport' ? '여권 접수처' : '주민센터') + ' 왕복 경로를 찾지 못했어요.'}</div>
      {measured && <div className="geo-credit">
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
        {' · '}<a href="https://project-osrm.org/" target="_blank" rel="noopener noreferrer">OSRM</a>
        {' · '}<a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener noreferrer">지도 수정</a>
        {' · '}<a href="https://apihub.kma.go.kr/apiList.do?seqApi=10" target="_blank" rel="noopener noreferrer">기상청</a>
        {' · '}<a download="offices.json" href={officeFile}>좌표·출처</a>
      </div>}
    </div>
  )
}
