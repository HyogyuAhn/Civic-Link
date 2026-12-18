import { memo } from 'react'
import { IeumiFigure } from './IeumiFigure'
import { IeumiProps } from './IeumiProps'
import './mascot.css'

export type MascotMotion =
  | 'welcome'
  | 'idle'
  | 'thinking'
  | 'speaking'
  | 'folder'
  | 'search'
  | 'compare'
  | 'law'
  | 'camera'
  | 'fees'
  | 'send'
  | 'writing'
  | 'asking'
  | 'done'
  | 'eco'

// A real activation of the welcome button (including Enter or Space) gives
// one small hop. A tap never creates another timer or a second hover target.
function welcomeButton(node: HTMLSpanElement | null) {
  const button = node?.closest('button')
  if (!node || !button) return
  let hop: Animation | undefined
  const greet = () => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    hop?.cancel()
    hop = node.animate([
      { transform: 'none' },
      { transform: 'scale(1.04, .92)', offset: .19 },
      { transform: 'translateY(-8%) rotate(-4deg)', offset: .48 },
      { transform: 'scale(1.03, .96)', offset: .77 },
      { transform: 'none' },
    ], { duration: 590, easing: 'ease-in-out' })
  }
  button.addEventListener('click', greet)
  return () => {
    button.removeEventListener('click', greet)
    hop?.cancel()
  }
}

// The text beside the figure already names the speaker and announces progress.
// Stable props keep the figure mounted across keystrokes and related stages.
export const Mascot = memo(function Mascot({ motion }: { motion: MascotMotion }) {
  return (
    <span className="mascot" data-motion={motion} aria-hidden="true"
      ref={motion === 'welcome' ? welcomeButton : undefined}>
      <IeumiFigure />
      <IeumiProps motion={motion} />
    </span>
  )
})
