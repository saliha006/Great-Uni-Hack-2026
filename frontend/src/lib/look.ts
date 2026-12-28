// How the page looks for this reader: text size, tint, spacing and motion. Kept apart from the study data, so the
// guided demo (which has its own storage) still opens in the look the reader chose.
import { useSyncExternalStore } from 'react'
import { LOCAL_STORAGE_KEY } from './workspace'

export type Tint = 'sea' | 'sand' | 'night'
export interface Look {
  size: 0 | 1 | 2
  tint: Tint | null // null follows the device: Sea by day, Night when it is set to dark
  space: boolean
  still: boolean
}

const KEY = 'attune:look:v1'
const initial: Look = { size: 0, tint: null, space: false, still: false }
const dark = () => matchMedia('(prefers-color-scheme: dark)')
export const tintOf = (look: Look): Tint => look.tint ?? (dark().matches ? 'night' : 'sea')

function read(): Look {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return { ...initial, ...(JSON.parse(raw) as Partial<Look>) }
    // The setting before this one was a light or dark theme, stored with the study data.
    const theme = (JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) ?? '{}') as { theme?: string }).theme
    return { ...initial, tint: theme === 'dark' ? 'night' : theme === 'light' ? 'sea' : null }
  } catch {
    return initial
  }
}

let look = read()
const listeners = new Set<() => void>()

function apply() {
  const root = document.documentElement
  Object.assign(root.dataset, {
    tint: tintOf(look),
    size: String(look.size),
    space: look.space ? 'more' : '',
    still: look.still ? 'on' : '',
  })
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(root).getPropertyValue('--ground').trim())
  window.dispatchEvent(new Event('attune-look')) // the glass is drawn, so it has to repaint in the new colours
  listeners.forEach((l) => l())
}

export function startLook() {
  apply()
  dark().addEventListener('change', apply)
}

export function setLook(patch: Partial<Look>) {
  look = { ...look, ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(look))
  } catch {
    /* the choice lasts until the page closes */
  }
  apply()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const useLook = () => useSyncExternalStore(subscribe, () => look)
