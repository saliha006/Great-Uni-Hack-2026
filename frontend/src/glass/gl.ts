// Shared by the dial and the chart: the light, the coloured pieces, springs and the WebGL start-up.
import type { Method } from '../api/types'

export const COMMON = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uSize; uniform float uDpr,uDark; uniform vec3 uGround,uInk;
const vec2 L=vec2(-.51,-.86);   // towards the light, the same in every picture
float box(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
// A ray going straight down meets glass whose surface leans by "slope" towards n.
vec2 bend(vec2 n,float slope,float depth){ vec3 r=refract(vec3(0.,0.,-1.),normalize(vec3(n*slope,1.)),1./1.5); return r.xy/max(-r.z,.15)*depth; }
float lean(float q){ float q3=q*q*q; return q3/pow(max(1.-q3*q,.004),.75); }
`
const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`

// Colour and shape of each method. The two methods that aren't live yet share the recall look.
export const KIND: Record<Method, number> = { FEYNMAN: 0, PRACTICE_TEST: 1, ACTIVE_RECALL: 2, SPACED_FLASHCARDS: 2, BLURTING: 2 }
export interface Palette {
  ground: string
  ink: string
  c: string[]
  dark: boolean
}
export interface Spring {
  x: number
  v: number
  to: number
}
type Uniform = (name: string) => WebGLUniformLocation | null

const css = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
export const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
export const palette = (): Palette => ({
  ground: css('--ground'),
  ink: css('--ink-soft'),
  c: [css('--feynman'), css('--practice'), css('--recall')],
  dark: document.documentElement.dataset.tint === 'night',
})
const mq = (q: string) => matchMedia(q).matches
export const isStill = () => document.documentElement.dataset.still === 'on' || mq('(prefers-reduced-motion: reduce)')

export const S = (x: number): Spring => ({ x, v: 0, to: x })
// Moves one value towards its target. Returns true while it is still moving.
export function go(s: Spring, dt: number, resp = 0.42, damp = 0.9, eps = 0.001): boolean {
  if (isStill()) {
    s.x = s.to
    s.v = 0
    return false
  }
  const w = 6.2832 / resp,
    h = dt / 4
  for (let i = 0; i < 4; i++) {
    s.v += (-w * w * (s.x - s.to) - 2 * damp * w * s.v) * h
    s.x += s.v * h
  }
  if (Math.abs(s.x - s.to) > eps || Math.abs(s.v) > eps * 20) return true
  s.x = s.to
  s.v = 0
  return false
}

export function program(gl: WebGL2RenderingContext, frag: string): Uniform | null {
  const sh = (t: number, s: string) => {
    const o = gl.createShader(t)!
    gl.shaderSource(o, s)
    gl.compileShader(o)
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn(gl.getShaderInfoLog(o))
    return o
  }
  const p = gl.createProgram()
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT))
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, frag))
  gl.bindAttribLocation(p, 0, 'a')
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null
  gl.useProgram(p)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  const u: Record<string, WebGLUniformLocation | null> = {}
  return (n) => (u[n] ??= gl.getUniformLocation(p, n))
}

// One canvas that draws only while something moves.
export abstract class Stage<O extends object> {
  protected canvas: HTMLCanvasElement
  protected gl: WebGL2RenderingContext | null
  protected u: Uniform | null
  protected ctx: CanvasRenderingContext2D | null = null
  protected pal!: Palette
  protected dpr = 1
  protected lost = false
  private visible = true
  private dead = false
  private raf = 0
  private last?: number
  private off: (() => void)[] = []
  private io: IntersectionObserver
  private ro: ResizeObserver

  constructor(
    protected root: HTMLElement,
    frag: string,
    protected o: O,
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.setAttribute('aria-hidden', 'true')
    root.prepend(this.canvas)
    this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' })
    this.u = this.gl && program(this.gl, frag)
    if (!this.u) {
      const c = this.canvas
      this.gl = null
      this.ctx = c.getContext('2d')
      if (!this.ctx) {
        this.canvas = c.cloneNode() as HTMLCanvasElement
        c.replaceWith(this.canvas)
        this.ctx = this.canvas.getContext('2d')
      }
    }
    const on = (t: EventTarget, e: string, f: (ev: Event) => void) => {
      t.addEventListener(e, f)
      this.off.push(() => t.removeEventListener(e, f))
    }
    on(this.canvas, 'webglcontextlost', (e) => {
      e.preventDefault()
      this.lost = true
    })
    on(this.canvas, 'webglcontextrestored', () => {
      this.u = this.gl && program(this.gl, frag)
      this.lost = false
      this.measure()
    })
    on(document, 'visibilitychange', () => this.kick())
    on(window, 'attune-look', () => this.measure())
    this.io = new IntersectionObserver(([e]) => {
      this.visible = e.isIntersecting
      this.kick()
    })
    this.io.observe(root)
    this.ro = new ResizeObserver(() => this.measure())
    this.ro.observe(root)
  }
  protected abstract measure(): void
  protected abstract step(dt: number): boolean
  protected abstract draw(): void

  protected size(w: number, h: number, least = 1) {
    this.dpr = Math.max(Math.min(devicePixelRatio || 1, 2), least)
    const W = Math.round(w * this.dpr),
      H = Math.round(h * this.dpr),
      c = this.canvas
    if (c.width !== W || c.height !== H) {
      c.width = W
      c.height = H
    }
    if (this.gl && this.u && !this.lost) {
      const { gl, u, pal } = this
      gl.viewport(0, 0, W, H)
      gl.uniform2f(u('uSize'), w, h)
      gl.uniform1f(u('uDpr'), this.dpr)
      gl.uniform1f(u('uDark'), pal.dark ? 1 : 0)
      gl.uniform3fv(u('uGround'), hex(pal.ground))
      gl.uniform3fv(u('uInk'), hex(pal.ink))
    }
  }
  protected kick() {
    if (!this.raf && !this.dead && this.visible && !document.hidden) this.raf = requestAnimationFrame((t) => this.frame(t))
  }
  private frame(now: number) {
    this.raf = 0
    const dt = Math.min((now - (this.last ?? now - 16)) / 1000, 0.034)
    this.last = now
    const busy = this.step(dt)
    this.draw()
    if (busy) this.kick()
    else this.last = undefined
  }
  destroy() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.off.forEach((f) => f())
    this.io.disconnect()
    this.ro.disconnect()
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext()
    this.canvas.remove()
  }
}
