import type { MascotMotion } from './Mascot'
import './ieumi-props.css'

const ink = '#174c47'

// The folded corner faces away from the lens and the pencil.
function Sheet({ paper = '#fffef7', blank = false }: { paper?: string; blank?: boolean }) {
  return (
    <g stroke={ink} strokeWidth="2.6">
      <path d="M0 8 8 0H24Q27 0 27 3V30Q27 33 24 33H3Q0 33 0 30Z" fill={paper} />
      <path d="M0 8H6Q8 8 8 6V0Z" fill="#98d9bc" strokeWidth="1.6" />
      {!blank && (
        <path d="M7 13H20M7 19H20M7 25H15" stroke="#6a978f" strokeWidth="2" />
      )}
    </g>
  )
}

function Tool({ motion }: { motion: MascotMotion }) {
  switch (motion) {
    case 'speaking':
      return (
        <g className="voice" stroke={ink} strokeWidth="2.7">
          <path d="M68 14Q68 3 82 3T96 14Q96 25 81 24L72 29 74 23Q68 21 68 14Z" fill="#d6f6de" />
          <path d="M76 11H88M76 17H83" />
        </g>
      )
    case 'folder':
      return (
        <g stroke={ink} strokeWidth="3">
          <path d="M50 89V64Q50 60 54 60H65L70 65H87V91H52Z" fill="#e5a143" />
          <g className="file">
            <g transform="translate(57 56) rotate(5)"><Sheet /></g>
          </g>
          <path className="cover" fill="#ffce63" d="M51 91 56 73Q57 71 60 71H95L89 91Z" />
        </g>
      )
    case 'law':
      return (
        <g transform="translate(0 2)" stroke={ink}>
          <path d="M45 63Q59 60 70 67Q82 60 95 63V89Q82 87 70 93Q58 87 45 89Z"
            fill="#fffced" strokeWidth="3" />
          <path d="M70 67V92M51 71 63 74M51 78 61 80M77 74 89 71M77 81 85 79" strokeWidth="2.5" />
          <path className="bookmark" d="M81 64V78L85 75 89 78V63Z" strokeWidth="2" fill="#ff956a" />
        </g>
      )
    case 'camera':
      return (
        <>
          <path className="focus" stroke="#1d7266" strokeWidth="2.5"
            d="M25 43V37H31M60 37H66V43M25 53V59H31M60 59H66V53" />
          <g className="camera" stroke={ink} strokeWidth="3">
            <path d="M56 70H64L67 64H80L83 70H92V91H56Z" fill="#83cfc0" />
            <circle cx="74" cy="80" r="8" fill="#fff" />
            <circle cx="74" cy="80" r="3" fill="#278879" stroke="none" />
          </g>
        </>
      )
    case 'fees':
      return (
        <g stroke="#805026" strokeWidth="2.8">
          <path d="M50 77Q62 72 75 77V90Q62 95 50 90Z" fill="#f9b73a" />
          <path d="M50 83Q62 88 75 83" />
          <g className="coin">
            <circle cx="80" cy="77" r="14" fill="#ffda68" />
            <path d="M72 72 76 83 80 72 84 83 88 72M70 77H90" strokeWidth="2.4" />
          </g>
        </g>
      )
    case 'send':
      return (
        <g stroke={ink} strokeWidth="3">
          <rect x="65" y="54" width="27" height="42" rx="5" fill="#62b8ab" />
          <path d="M69 60H88V87H69Z" fill="#e1fff2" stroke="none" />
          <path d="M76 91H81" />
          <g className="transfer">
            <g transform="translate(44 63) scale(.83)"><Sheet /></g>
          </g>
        </g>
      )
    case 'thinking':
      return (
        <g className="thought" fill="#218270" stroke="#e4fff2" strokeWidth="1.8">
          <circle cx="71" cy="18" r="4.5" />
          <circle cx="83" cy="16" r="4.5" />
          <circle cx="95" cy="14" r="4.5" />
        </g>
      )
    case 'search':
      return (
        <>
          <g transform="translate(53 64) rotate(-6)"><Sheet /></g>
          <g className="lens" stroke="#153e51">
            <path d="M84 82 95 93" strokeWidth="10" />
            <path d="M86 84 95 93" stroke="#ffc357" strokeWidth="5" />
            <circle cx="76" cy="74" r="12" stroke="#f0fbfc" strokeWidth="7" />
            <circle cx="76" cy="74" r="12" fill="#93def0" fillOpacity=".85" strokeWidth="4.5" />
            <path d="M69.5 73Q70 69 74 68" stroke="white" strokeWidth="3" />
          </g>
        </>
      )
    case 'compare':
      return (
        <g transform="translate(74 94)">
          <g transform="rotate(-15) translate(-20 -33)"><Sheet paper="#ffedb7" /></g>
          <g className="page">
            <g transform="rotate(15) translate(-7 -33)"><Sheet /></g>
          </g>
        </g>
      )
    case 'writing':
      return (
        <>
          <g transform="translate(54 62)"><Sheet blank /></g>
          <path className="mark" d="M60 81 65 86 76 74" stroke="#168365" strokeWidth="3.6" pathLength="1" />
          <g className="pencil">
            <g transform="translate(65 86) rotate(37)" stroke="#674222" strokeWidth="2.4">
              <path d="M0 0 -5.5-10V-36Q-5.5-40-1.5-40H1.5Q5.5-40 5.5-36V-10Z" fill="#ffca49" />
              <path d="M-5.5-31V-36Q-5.5-40-1.5-40H1.5Q5.5-40 5.5-36V-31Z" fill="#ff9084" />
              <path d="M-5.5-10H5.5L0 0Z" fill="#fff1cf" />
              <path d="M-2-27V-14" stroke="#fff2a7" />
            </g>
          </g>
        </>
      )
    case 'asking': {
      const hook = 'M75 10C76 1 93 2 91 11C90 16 82 15 82 20'
      return (
        <g className="ask-sign">
          <path d={hook} stroke="#823f17" strokeWidth="8.5" />
          <path d={hook} stroke="#ffca48" strokeWidth="5.3" />
          <circle cx="82" cy="29" r="3.6" fill="#ffca48" stroke="#823f17" strokeWidth="1.7" />
        </g>
      )
    }
    case 'done':
      return (
        <g className="tick">
          <path d="M70 16 79 25 96 6" stroke="#e1fff0" strokeWidth="10" />
          <path d="M70 16 79 25 96 6" stroke="#16825d" strokeWidth="6.7" />
        </g>
      )
    case 'eco':
      return (
        <g className="leaf" stroke={ink} strokeWidth="2.8">
          <path d="M73 25C66 5 85 8 96 2Q98 30 73 25Z" fill="#b7e765" />
          <path d="M68 31Q74 21 87 14" />
        </g>
      )
  }
}

export function IeumiProps({ motion }: { motion: MascotMotion }) {
  if (motion === 'welcome' || motion === 'idle') return null
  return (
    <svg
      className="ieumi-props"
      viewBox="0 0 100 100"
      aria-hidden="true"
      focusable="false"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <Tool motion={motion} />
    </svg>
  )
}
