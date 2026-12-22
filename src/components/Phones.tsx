import type { Platform } from '../data/backend.ts'
import { PLATFORMS, PLATFORM_NAMES } from '../view.ts'

export interface PhoneShow {
  screen: 'blank' | 'boot' | 'fail' | 'shot'
  note?: string
  shot?: string | null
  alt?: string
  badge?: { kind: 'ok' | 'bad' | 'run'; text: string } | null
}

const SYSTEMS: Record<Platform, string> = { ios: 'iOS simulator', android: 'Android emulator' }

function Device({ platform, show }: { platform: Platform; show: PhoneShow }) {
  const kind = show.screen === 'shot' ? '' : show.screen
  return (
    <div className={`dev ${platform === 'android' ? 'and' : ''} ${kind}`}>
      {show.screen !== 'shot' && <div className="isl" aria-hidden="true" />}
      <div className="scr">
        {show.screen === 'shot' && show.shot ? (
          <img src={show.shot} alt={show.alt ?? ''} />
        ) : (
          <div>
            {show.screen === 'boot' && <div className="spin" aria-hidden="true" />}
            {show.note}
          </div>
        )}
      </div>
      {show.badge && <div className={`bdg ${show.badge.kind}`}>{show.badge.text}</div>}
    </div>
  )
}

export function Phones({ show, caption, small }: { show: Record<Platform, PhoneShow>; caption: string; small?: boolean }) {
  return (
    <div className={`stage ${small ? 'sm' : ''}`}>
      <div className="phones">
        {PLATFORMS.map((platform) => (
          <div className="phone" key={platform}>
            <Device platform={platform} show={show[platform]} />
            <div className="pname">Cloud {PLATFORM_NAMES[platform]}</div>
            <div className="pmeta">{SYSTEMS[platform]}</div>
          </div>
        ))}
      </div>
      <div className="snap">{caption}</div>
    </div>
  )
}
