import { useLayoutEffect, useRef, type PointerEvent } from 'react'
import { isStill } from '../glass/gl'

interface Box {
  x: number
  y: number
  w: number
  h: number
}
const boxOf = (el: HTMLElement): Box => ({ x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight })
const px = (b: Box) => ({ left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` })

// A row of choices with a glass thumb over the chosen one. Tap a word, slide the thumb, or use the arrow keys.
export function Switch<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: T
  onChange: (value: T) => void
  options: { value: T; text: string; note?: string }[]
}) {
  const root = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLSpanElement>(null)
  const drag = useRef<{ x: number; id: number; b: Box; on?: boolean } | null>(null)
  const was = useRef<Box | null>(null)
  const cells = () => [...root.current!.querySelectorAll('label')]
  const chosen = () => cells()[options.findIndex((o) => o.value === value)]
  const put = (b: Box) => {
    was.current = b
    Object.assign(thumb.current!.style, px(b))
  }

  const settle = () => {
    const el = chosen()
    if (!el) return
    const b = boxOf(el),
      a = was.current
    put(b)
    if (!a || isStill() || (Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1)) return
    const mid = { x: Math.min(a.x, b.x) + Math.abs(a.x - b.x) * 0.22, y: (a.y + b.y) / 2, w: Math.max(a.w, b.w) * 1.12, h: b.h - 4 } // it stretches on the way
    thumb.current!.animate(
      [px(a), { ...px(mid), offset: 0.42 }, { ...px({ ...b, x: b.x - Math.sign(a.x - b.x) * 5 }), offset: 0.76 }, px(b)],
      { duration: 380, easing: 'ease-out' },
    )
  }
  useLayoutEffect(settle, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const ro = new ResizeObserver(() => {
      const el = chosen()
      if (el && !drag.current?.on) put(boxOf(el))
    })
    ro.observe(root.current!)
    cells().forEach((c) => ro.observe(c))
    return () => ro.disconnect()
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps

  const down = (e: PointerEvent) => {
    if (!e.button && was.current) drag.current = { x: e.clientX, id: e.pointerId, b: was.current }
  }
  const move = (e: PointerEvent) => {
    const d = drag.current,
      el = root.current!
    if (!d) return
    if (!d.on) {
      if (Math.abs(e.clientX - d.x) < 6) return
      const x = d.x - el.getBoundingClientRect().left
      if (x < d.b.x || x > d.b.x + d.b.w) {
        drag.current = null
        return
      }
      d.on = true
      el.setPointerCapture(d.id)
      el.dataset.held = ''
    }
    put({ ...d.b, x: Math.max(5, Math.min(el.clientWidth - d.b.w - 5, d.b.x + e.clientX - d.x)) })
  }
  const up = () => {
    const d = drag.current,
      el = root.current!
    drag.current = null
    if (!d?.on || !was.current) return
    delete el.dataset.held
    const mid = was.current.x + was.current.w / 2
    const gap = (c: HTMLElement) => Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid)
    const all = cells(),
      near = options[all.indexOf(all.reduce((a, b) => (gap(b) < gap(a) ? b : a)))]
    el.dataset.dragged = ''
    setTimeout(() => delete el.dataset.dragged)
    if (near.value === value) settle()
    else onChange(near.value)
  }

  return (
    <fieldset className="switch-wrap">
      <legend className="sr-only">{label}</legend>
      <div
        className="switch"
        ref={root}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onClickCapture={(e) => {
          if ('dragged' in root.current!.dataset) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        <span className="thumb" ref={thumb} aria-hidden="true" />
        {options.map((o) => (
          <label key={o.value}>
            <input type="radio" name={label} checked={o.value === value} onChange={() => onChange(o.value)} />
            <span>
              <b>{o.text}</b>
              {o.note && <small>{o.note}</small>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
