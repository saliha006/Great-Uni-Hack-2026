// The chart: one coloured piece for each session, and a tall glass reader that enlarges the sessions under it without moving them up or down.
import type { Method } from '../api/types'
import { COMMON, go, hex, KIND, palette, program, S, Stage, type Palette, type Spring } from './gl'
const FRAG =
  COMMON +
  `
uniform vec3 uC[3];
uniform int uN;
uniform vec4 uP[48];     // x, y, radius, kind (0 round, 1 square, 2 triangle)
uniform float uDim[48];
uniform float uLine[5]; uniform vec2 uSpan;
uniform vec4 uLens;      // centre, half size
uniform float uZoom;
float cover(float d){ return clamp(.5-d*uDpr,0.,1.); }
float tri(vec2 p,float r){ p.y=-p.y+r*.12; const float k=1.7320508; float s=r*.72; p.x=abs(p.x)-s; p.y+=s/k; if(p.x+k*p.y>0.) p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.; p.x-=clamp(p.x,-2.*s,0.); return -length(p)*sign(p.y)-r*.36; }
float shape(vec2 p,float r,float k){ return k<.5?length(p)-r : k<1.5?box(p,vec2(r*.86),r*.36) : tri(p,r); }
vec3 bead(vec3 col,vec2 q,float r,float kind,float dim){
  float d=shape(q,r,kind); if(d>1.5) return col;
  vec2 e=vec2(r*.02+.01,0.), g=vec2(shape(q+e.xy,r,kind)-d,shape(q+e.yx,r,kind)-d); g/=max(length(g),1e-5);
  vec3 C=uC[int(kind+.5)];
  float b=r*(kind<.5?1.:.62), t=clamp(1.+d/b,0.,1.), z=sqrt(max(1.-t*t,0.)); vec2 n=g*t; float lit=dot(n,L);
  vec3 body=C*(.88+.08*z);
  body=mix(body,C*C*.62,.45*smoothstep(.15,1.,lit));
  body=mix(body,min(C*1.28+.13,vec3(1.)),smoothstep(.05,.95,-lit)*.9);
  vec2 w=vec2(dot(n,L),dot(n,vec2(-L.y,L.x))); if(kind<.5) w.x+=w.y*w.y*.62;
  body+=smoothstep(.13,.06,abs(w.x-.66))*smoothstep(.40,.26,abs(w.y))*.62*smoothstep(4.,9.,r);
  body+=.10*pow(t,8.);
  body=mix(body,mix(uGround,C,.50),dim*.66);
  return mix(col,body,cover(d));
}
vec3 scene(vec2 p,float z){
  vec3 col=uGround;
  for(int i=0;i<5;i++) if(uLine[i]>0.) col=mix(col,mix(uGround,uInk,.20),clamp(1.1-abs(p.y-uLine[i])*1.2,0.,1.)*step(uSpan.x,p.x)*step(p.x,uSpan.y));
  for(int i=0;i<uN;i++){ vec4 P=uP[i]; float r=P.z*z; vec2 q=p-vec2(uLens.x+(P.x-uLens.x)*z,P.y); if(abs(q.x)>r*2.6||abs(q.y)>r*2.8) continue;
    float s=shape(q+L*r*.34,r*.94,P.w), on=1.-uDim[i]*.85; vec3 C=uC[int(P.w+.5)];
    col=mix(col,col*mix(vec3(uDark>.5?.25:.38),C,.42),smoothstep(r*.62,-r*.45,s)*.55*on);
    col=mix(col,mix(col,min(C*1.25+.12,vec3(1.)),.75),smoothstep(r*.62,0.,length(q+L*r*1.10))*.55*on);
  }
  for(int i=0;i<uN;i++){ vec4 P=uP[i]; float r=P.z*z; vec2 q=p-vec2(uLens.x+(P.x-uLens.x)*z,P.y); if(abs(q.x)<r*1.4&&abs(q.y)<r*1.4) col=bead(col,q,r,P.w,uDim[i]); }
  return col;
}
void main(){
  vec2 p=vec2(gl_FragCoord.x,uSize.y*uDpr-gl_FragCoord.y)/uDpr; vec3 col=scene(p,1.);
  if(uLens.z>0.){
    vec2 c=p-uLens.xy,b=uLens.zw; float r=min(b.x,30.), d=box(c,b,r);
    if(d<40.){
      col*=mix(vec3(1.),uDark>.5?vec3(.35,.42,.44):vec3(.52,.68,.71),.55*smoothstep(26.,-18.,box(c+L*13.,b-3.,r)));
      col*=1.-.20*exp(-max(box(c+L*2.5,b,r),0.)/4.);
      float a=cover(d);
      if(a>0.){
        vec2 e=vec2(.75,0.), n=vec2(box(c+e.xy,b,r)-box(c-e.xy,b,r),box(c+e.yx,b,r)-box(c-e.yx,b,r)); n/=max(length(n),1e-4);
        float bez=min(r*.62,17.), q=1.-clamp(-d/bez,0.,1.), q3=q*q*q, f=dot(n,L); vec2 off=bend(n,lean(q),bez*1.8);
        vec3 m=scene(p+off,uZoom), g=m; if(q>.03) g=vec3(scene(p+off*.94,uZoom).r,m.g,scene(p+off*1.06,uZoom).b);
        g=mix(g,vec3(1.),uDark>.5?.05:.16);
        g*=mix(vec3(1.),vec3(.70,.87,.87),q3*.6); g*=1.-.18*q3*max(-f,0.)*(1.-smoothstep(.9,1.,q));
        float edge=smoothstep(2.4,.4,abs(-d-1.4)); g+=edge*(.95*pow(max(f,0.),1.2)+.75*pow(max(-f,0.),1.8)+.18);
        float band=smoothstep(.42,.58,q)*smoothstep(.86,.70,q); g+=band*(.40*pow(max(f,0.),3.)+.14*pow(max(-f,0.),3.));
        col=mix(col,g,a);
      }
    }
  }
  o=vec4(col,1.);
}`
const paintC = (gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null, pal: Palette) =>
  gl.uniform3fv(u('uC'), pal.c.flatMap(hex))
function flat(x: CanvasRenderingContext2D, pal: Palette, k: number, cx: number, cy: number, r: number, dim = 0) {
  x.save()
  x.globalAlpha = 1 - dim * 0.7
  x.beginPath()
  if (k === 0) x.arc(cx, cy, r, 0, 7)
  else if (k === 1) x.roundRect(cx - r * 0.86, cy - r * 0.86, r * 1.72, r * 1.72, r * 0.36)
  else {
    x.moveTo(cx, cy - r)
    x.lineTo(cx + r, cy + r * 0.75)
    x.lineTo(cx - r, cy + r * 0.75)
    x.closePath()
  }
  x.fillStyle = pal.c[k]
  x.fill()
  x.restore()
}

/* Pictures of single pieces for the key beside the chart. Drawn over black and over white to recover real transparency. */
let cache: { key: string; out: Record<string, string> } | null = null
export function pieceImages(): Record<string, string> {
  const pal = palette(),
    key = JSON.stringify(pal)
  if (cache?.key === key) return cache.out
  const N = 128,
    r = 42,
    out: Record<string, string> = {},
    cv = document.createElement('canvas')
  cv.width = cv.height = N
  const gl = cv.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true }),
    u = gl && program(gl, FRAG)
  const to = document.createElement('canvas')
  to.width = to.height = N
  const x = to.getContext('2d')!
  for (const [m, k] of Object.entries(KIND)) {
    x.clearRect(0, 0, N, N)
    if (!gl || !u) flat(x, pal, k, N / 2, N / 2, r)
    else {
      const shot = (v: number) => {
        gl.viewport(0, 0, N, N)
        paintC(gl, u, pal)
        gl.uniform3f(u('uGround'), v, v, v)
        gl.uniform3f(u('uInk'), 0, 0, 0)
        gl.uniform1f(u('uDark'), 0)
        gl.uniform2f(u('uSize'), N, N)
        gl.uniform1f(u('uDpr'), 1)
        gl.uniform1i(u('uN'), 1)
        gl.uniform4f(u('uP[0]'), N / 2 - 4, N / 2 - 6, r, k)
        gl.uniform4f(u('uLens'), 0, 0, 0, 0)
        gl.uniform1fv(u('uLine'), [0, 0, 0, 0, 0])
        gl.uniform1f(u('uZoom'), 1)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        const b = new Uint8Array(N * N * 4)
        gl.readPixels(0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, b)
        return b
      }
      const w = shot(1),
        b = shot(0),
        im = x.createImageData(N, N)
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const s = ((N - 1 - j) * N + i) * 4,
            d = (j * N + i) * 4,
            a = 1 - Math.min(w[s] - b[s], w[s + 1] - b[s + 1], w[s + 2] - b[s + 2]) / 255
          for (let c = 0; c < 3; c++) im.data[d + c] = a > 0.004 ? Math.min(255, b[s + c] / a) : 0
          im.data[d + 3] = a * 255
        }
      x.putImageData(im, 0, 0)
    }
    out[m] = to.toDataURL()
  }
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  cache = { key, out }
  return out
}

export const MAX_POINTS = 48 // the size of the shader's arrays
export interface Point {
  method: Method
  score: number
  focus: number | null
}
export interface ChartLayout {
  X: (at: number) => number
  Y: (value: number) => number
  gap: number
}
export interface ChartOptions {
  points: Point[] // evenly spaced, oldest first
  at: number // the one under the reader
  metric: 'score' | 'focus'
  period: [number, number] | null // these stay bright, the rest step back
  lines: number[]
  lo: number // value at the bottom edge
  drop?: boolean // let the newest one fall in
  held?: boolean
  onLayout?: (layout: ChartLayout) => void
  onMove?: (x: number, width: number) => void
}
interface Bead {
  at: number
  kind: number
  y: Spring
  dim: Spring
  r: Spring
  fresh?: boolean
}

export class ChartStage extends Stage<ChartOptions> {
  private t: Spring
  private p: Bead[] = []
  private w = 0
  private h = 0
  private lw = 0
  private left = 0
  private x0 = 0
  private x1 = 0
  private gap = 1
  private r = 1
  private zoom = 1
  private top = 0
  private bottom = 0

  constructor(root: HTMLElement, opts: ChartOptions) {
    super(root, FRAG, opts)
    this.t = S(opts.at)
    this.measure()
  }
  private get span() {
    return Math.max(this.o.points.length - 1, 9)
  }
  set(o: Partial<ChartOptions>) {
    Object.assign(this.o, o)
    if (!this.pal) return
    if (!this.o.held) this.t.to = this.o.at
    this.aim()
    this.kick()
  }
  protected measure() {
    const w = (this.w = this.root.clientWidth),
      h = (this.h = this.root.clientHeight)
    if (!w || !h) return
    this.pal = palette()
    this.size(w, h)
    const em = parseFloat(getComputedStyle(this.root).fontSize),
      small = w < 640
    this.lw = small ? 58 : 88
    const pad = this.root.querySelector<HTMLElement>('.y')?.offsetLeft ?? 10
    this.left = pad + em * 2.9
    this.x0 = this.left + (small ? this.lw / 2 : 34)
    this.x1 = w - this.lw / 2 - 6
    this.gap = (this.x1 - this.x0) / this.span
    this.r = Math.min(this.gap * 0.5, 17)
    this.zoom = Math.min(small ? 14 / this.r : 25 / this.r, 3.4)
    this.top = 40
    this.bottom = h - 48
    this.o.onLayout?.({ X: (at) => this.x0 + at * this.gap, Y: this.Y, gap: this.gap })
    this.aim(!this.p.length || !this.o.drop)
    this.draw()
    this.kick()
  }
  Y = (v: number) => this.bottom - ((v - this.o.lo) / (100 - this.o.lo)) * (this.bottom - this.top)
  private aim(snap = false) {
    const { points, metric, period } = this.o
    this.p = points.map((s, i) => {
      const old = this.p[i],
        none = metric === 'focus' && s.focus == null,
        y = this.Y(metric === 'focus' ? (s.focus ?? s.score) : s.score),
        q: Bead = old || { at: i, kind: 0, y: S(y), dim: S(0), r: S(1) }
      if (!old && this.o.drop && i === points.length - 1) {
        q.y.x = -20
        q.fresh = true
      }
      q.kind = KIND[s.method]
      q.y.to = y
      q.dim.to = period && (i < period[0] || i > period[1]) ? 1 : 0
      q.r.to = none ? 0 : 1
      if (snap && !q.fresh)
        for (const k of ['y', 'dim', 'r'] as const) {
          q[k].x = q[k].to
          q[k].v = 0
        }
      return q
    })
  }
  indexAt(x: number) {
    return (x - this.x0) / this.gap
  }
  hold(x: number) {
    this.t.to = Math.max(-0.4, Math.min(this.o.points.length - 0.6, this.indexAt(x)))
    this.kick()
  }
  protected step(dt: number) {
    let busy = go(this.t, dt, this.o.held ? 0.12 : 0.36, 0.8, 0.003)
    for (const q of this.p) {
      busy = go(q.y, dt, 0.5, 0.62, 0.05) || busy
      busy = go(q.dim, dt, 0.3, 1, 0.01) || busy
      busy = go(q.r, dt, 0.3, 1, 0.01) || busy
      if (!busy) q.fresh = false
    }
    return busy
  }
  protected draw() {
    if (!this.w || !this.p.length) return
    const sq = Math.min((Math.abs(this.t.v) * this.gap) / 5200, 0.16),
      hw = (this.lw / 2) * (1 + sq),
      x = this.x0 + this.t.x * this.gap,
      y = this.h / 2 - 7,
      hh = this.h / 2 - 15 - sq * 14,
      px = (at: number) => this.x0 + at * this.gap
    this.o.onMove?.(x, this.lw)
    if (this.gl && this.u && !this.lost) {
      const { gl, u, p } = this
      paintC(gl, u, this.pal)
      gl.uniform1i(u('uN'), p.length)
      gl.uniform4fv(
        u('uP'),
        p.flatMap((q) => [px(q.at), q.y.x, this.r * q.r.x + 0.001, q.kind]),
      )
      gl.uniform1fv(
        u('uDim'),
        p.map((q) => q.dim.x),
      )
      const l = this.o.lines.map(this.Y)
      while (l.length < 5) l.push(0)
      gl.uniform1fv(u('uLine'), l)
      gl.uniform2f(u('uSpan'), this.left, this.w)
      gl.uniform4f(u('uLens'), x, y, hw, hh)
      gl.uniform1f(u('uZoom'), this.zoom)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    } else if (this.ctx) {
      const c = this.ctx
      c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      c.fillStyle = this.pal.ground
      c.fillRect(0, 0, this.w, this.h)
      c.fillStyle = this.pal.ink
      for (const l of this.o.lines) {
        c.globalAlpha = 0.25
        c.fillRect(this.left, this.Y(l), this.w, 1.5)
        c.globalAlpha = 1
      }
      for (const q of this.p) flat(c, this.pal, q.kind, px(q.at), q.y.x, this.r * q.r.x, q.dim.x)
      c.beginPath()
      c.roundRect(x - hw, y - hh, hw * 2, hh * 2, 30)
      c.fillStyle = this.pal.dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.35)'
      c.fill()
      c.lineWidth = 2
      c.strokeStyle = 'rgba(255,255,255,.9)'
      c.stroke()
      for (const q of this.p)
        if (Math.abs(q.at - this.t.x) < 0.6)
          flat(c, this.pal, q.kind, x + (px(q.at) - x) * this.zoom, q.y.x, this.r * this.zoom * q.r.x, q.dim.x)
    }
  }
}
