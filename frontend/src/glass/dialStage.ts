// The dial: a thick round glass dish with coloured liquid in it and a small glass grip on the rim.
// All lengths in the shader are shares of the dial's radius. A full turn is 30 or 60 minutes.
import type { Method } from '../api/types'
import { COMMON, go, hex, isStill, KIND, palette, S, Stage, type Spring } from './gl'
const FRAG =
  COMMON +
  `
const float TAU=6.2831853;
uniform vec3 uDial;   // centre, radius
uniform vec3 uC;      // colour of the liquid
uniform vec4 uLiq;    // where it ends, lean of its edge, wave, phase
uniform vec4 uGrip;   // angle, radius, stretch, pressed
uniform float uMini;  // 0 the big dial, 1 the small one in the top bar
float px,HUB,WALL;
float cov(float d){ return clamp(.5-d/px,0.,1.); }
float liq(vec2 p){
  float r=length(p), th=atan(p.x,-p.y); if(th<0.) th+=TAU;
  float rm=(HUB+WALL)*.5, hw=(WALL-HUB)*.5-mix(.012,.0,uMini), u=clamp((r-rm)/hw,-1.2,1.2);
  float e=max(uLiq.x+uLiq.y*u+uLiq.z*sin(u*2.6+uLiq.w),0.);
  float t=th-e*.5; if(t>TAU*.5) t-=TAU; if(t<-TAU*.5) t+=TAU;
  float k=min(hw*(t<0.?.05:mix(.30,.12,uMini)),e*rm*.5);
  vec2 q=vec2((abs(t)-e*.5)*r,abs(r-rm)-hw)+k;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-k+(e<.004?1.:0.);
}
vec3 lit_(float a,float b){ vec3 c=min(uC*a+b,vec3(1.)); c.g=min(c.g,max(.86,c.b)); return mix(c,uC,uC.b>uC.r?.28:0.); }
vec3 table(vec2 p){
  vec3 col=uGround; float r=length(p);
  float far=length(p+L*.115)-.99;
  col*=mix(vec3(1.),uDark>.5?vec3(.40,.46,.48):(uGround.b<uGround.r?vec3(.72,.66,.58):vec3(.56,.72,.75)),.62*smoothstep(.19,-.16,far));
  float s=liq(p+L*.205);                                   // light that went through the liquid lands beside the dial, coloured
  col=mix(col,lit_(1.10,.14),smoothstep(.20,-.13,s)*(uDark>.5?.36:.74)*smoothstep(1.26,1.04,r));
  col*=1.-.26*exp(-max(length(p+L*.018)-1.,0.)/.022);
  return col;
}
vec3 inside(vec2 p){
  float r=max(length(p),1e-4), f=dot(p/r,L);
  vec3 clear=uGround*(uDark>.5?1.20:1.03)+(uDark>.5?.012:.0);
  vec3 w=uDark>.5?uGround*.70:uGround*mix(vec3(.80,.89,.885),vec3(.90,.90,.90),step(uGround.b,uGround.r));
  float a=smoothstep(-.13,0.,r-WALL), b=smoothstep(.09,0.,r-HUB);
  w*=1.-.24*a*max(f,0.)-.20*b*max(-f,0.); w+=.09*a*max(-f,0.)+.05*b*max(f,0.);
  float s=liq(p+L*.045); w=mix(w,w*mix(vec3(.45),uC,.6),smoothstep(.07,-.05,s)*.62);
  float g=liq(p+L*.10);  w=mix(w,lit_(1.2,.16),smoothstep(.08,-.03,g)*.42);
  float d=liq(p);
  if(d<px){
    const float e=.012; vec2 n=vec2(liq(p+vec2(e,0.))-d,liq(p+vec2(0.,e))-d); n/=max(length(n),1e-5);
    float t=clamp(1.+d/.21,0.,1.), z=sqrt(max(1.-t*t,0.)); n*=t; float lit=dot(n,L);
    vec3 c=uC*(.955+.055*z)*(1.-.035*dot(p,L));
    c=mix(c,uC*uC*.74+uC*.10,.62*smoothstep(.25,1.,lit));                     // light enters on this side
    c=mix(c,lit_(1.24,.15),smoothstep(.10,.95,-lit)*.92);         // and gathers on that one
    c+=.42*smoothstep(.62,.72,t)*smoothstep(.90,.80,t)*smoothstep(.62,.92,lit)*(1.-uMini);
    c+=.10*pow(t,9.);
    w=mix(w,c,cov(d));
  }
  float ch=max(HUB-r,r-WALL);
  return mix(clear,w,cov(ch));
}
vec3 dial(vec2 p){
  float r=length(p); if(r>1.+px) return table(p);
  vec2 n=p/max(r,1e-4); float f=dot(n,L), bo=mix(.155,.20,uMini), q=clamp((r-(1.-bo))/bo,0.,1.), q3=q*q*q;
  vec2 off=-n*(.07*q+mix(.30,.22,uMini)*q*q);                                  // the round rim pulls the liquid outwards
  float h=smoothstep(HUB-.085,HUB,r)*step(r,HUB+.004); off+=n*h*h*.17;        // the edge of the middle picks up the liquid beside it
  vec3 m=inside(p+off), g=m;
  if(q>.03||h>.02) g=vec3(inside(p+off*.93).r,m.g,inside(p+off*1.07).b);
  g*=mix(vec3(1.),vec3(.72,.88,.89),q3*.55);
  g*=1.-.20*q3*max(-f,0.)*(1.-smoothstep(.9,1.,q));
  float cres=smoothstep(.0,.05,WALL-.035-r)*smoothstep(.0,.05,length(p-L*-.17)-.755)*smoothstep(HUB+.02,HUB+.07,r); // the sky, in the flat cover
  g=mix(g,vec3(1.),cres*(uDark>.5?.10:.22)*(1.-uMini));
  float edge=smoothstep(.014,.002,abs(1.-r-.007));
  g+=edge*(.95*pow(max(f,0.),1.4)+.75*pow(max(-f,0.),2.2)+.10);
  float band=smoothstep(.38,.56,q)*smoothstep(.88,.70,q);
  g+=band*(.62*pow(max(f,0.),5.)+.22*pow(max(-f,0.),5.));                     // the window, on the shoulder of the rim
  float he=smoothstep(.010,.002,abs(r-HUB+.004)); g+=he*(.55*pow(max(-f,0.),1.6)+.30*pow(max(f,0.),2.)+.06);
  g*=1.-.16*smoothstep(.05,.0,r-HUB)*step(HUB,r)*(1.-uMini);
  return mix(table(p),g,cov(r-1.));
}
void main(){
  vec2 p=(vec2(gl_FragCoord.x,uSize.y*uDpr-gl_FragCoord.y)/uDpr-uDial.xy)/uDial.z;
  px=1./(uDial.z*uDpr); HUB=mix(.455,.40,uMini); WALL=mix(.865,.86,uMini);
  vec3 col=dial(p);
  if(uGrip.y>.004){
    vec2 rad=vec2(sin(uGrip.x),-cos(uGrip.x)), tan_=vec2(-rad.y,rad.x), c=p-rad*.835; float R=uGrip.y;
    vec2 e=vec2(dot(c,tan_)/(1.+uGrip.z),dot(c,rad)/(1.-uGrip.z*.6)); float d=length(e)-R;
    if(d<R*1.6){
      vec2 n=(tan_*e.x+rad*e.y)/max(length(e),1e-4); float f=dot(n,L), lift=1.+uGrip.w*.5;
      float sh=length(c+L*R*.42*lift)-R*.98;
      col*=mix(vec3(1.),uDark>.5?vec3(.30,.36,.38):vec3(.40,.54,.57),mix(.72,.34,smoothstep(.98,1.06,length(p)))*smoothstep(R*.55*lift,-R*.4,sh));
      col*=1.-.34*exp(-max(d,0.)/(R*.10));
      if(d<px){
        float q=clamp(1.+d/(R*.58),0.,1.), q3=q*q*q; vec2 base=rad*.835+c/1.42, off=bend(n,lean(q),R*.95);
        vec3 m=dial(base+off), g=vec3(dial(base+off*.94).r,m.g,dial(base+off*1.06).b);
        g=mix(g,vec3(1.),uDark>.5?.13:.20)+.02;
        g*=mix(vec3(1.),vec3(.74,.90,.91),q3*.5);
        float edge=smoothstep(max(R*.085,px*2.6),px*.6,abs(-d-R*.045));
        g+=edge*(.95*pow(max(f,0.),1.2)+.80*pow(max(-f,0.),2.)+.22);
        float w=dot(e.x*tan_+e.y*rad,L)/R, v=dot(e.x*tan_+e.y*rad,vec2(-L.y,L.x))/R;
        g+=.85*smoothstep(.10,.05,abs(w+v*v*.55-.66))*smoothstep(.50,.36,abs(v));
        g+=.28*smoothstep(.55,.95,-w)*smoothstep(1.,.86,length(e)/R);
        col=mix(col,g,cov(d));
      }
    }
  }
  o=vec4(col,1.);
}`

const TURN = Math.PI * 2,
  REACH = 1.4 // the canvas is this much wider than the dial, for the light around it
export const angleOf = (minutes: number, turn: number) => (minutes / turn) * TURN

export interface DialOptions {
  angle: number
  method: Method
  grip?: boolean // the handle you turn it by
  mini?: boolean // the small one in the session's top bar
  held?: number | null // the angle under the finger while it is being turned
  hover?: boolean
  onMove?: (angle: number, radius: number) => void
}
interface Handoff {
  x: number
  y: number
  R: number
  angle: number
  grip: number
  mini: number
  c?: number[]
  at: number
}
let handoff: Handoff | null = null // where a dial last was, so the next screen's dial starts from there

export class DialStage extends Stage<DialOptions> {
  private a: Spring // angle
  private s = S(0) // how far the liquid's edge leans
  private g: Spring // size of the grip
  private press = S(0)
  private st = S(0) // stretch of the grip while it moves
  private c: Spring[] | null = null // colour
  private phase = 0.6
  private from: Handoff | null = null
  private f = 0
  private t0 = 0
  private c0?: number[]
  private R = 0
  private big = 0
  private w = 0
  private mini = 0
  private drawn = false

  constructor(root: HTMLElement, opts: DialOptions) {
    super(root, FRAG, opts)
    this.a = S(opts.angle)
    this.g = S(opts.grip ? 1 : 0)
    const h = handoff && performance.now() - handoff.at < 250 && !isStill() ? handoff : null
    if (h) {
      this.from = h
      this.f = 0
      this.t0 = performance.now()
      root.dataset.fly = ''
      this.a.x = h.angle
      this.g.x = h.grip
      this.c0 = h.c
    }
    this.measure()
  }
  set(o: Partial<DialOptions>) {
    Object.assign(this.o, o)
    if (!this.pal) return
    this.aim()
    this.kick()
  }
  slosh(k: number) {
    if (!isStill()) {
      this.s.v += k
      this.kick()
    }
  }
  private aim() {
    const c = hex(this.pal.c[KIND[this.o.method]])
    if (!this.c) this.c = (this.c0 || c).map(S)
    this.c.forEach((s, i) => {
      s.to = c[i]
    })
    if (this.o.held == null) this.a.to = this.o.angle
    else this.a.to = this.o.held
    this.g.to = this.o.grip ? 1 : 0
    this.press.to = this.o.held != null ? 1 : this.o.hover ? 0.45 : 0
  }
  protected measure() {
    const b = this.root.getBoundingClientRect()
    if (!b.width) return
    this.pal = palette()
    this.R = b.width / 2
    this.big = this.from ? Math.max(this.R, this.from.R) : this.R
    const w = Math.ceil(this.big * REACH * 2)
    this.w = w
    const s = this.canvas.style
    s.width = s.height = w + 'px'
    s.left = s.top = this.R - w / 2 + 'px'
    this.size(w, w, this.R < 60 && !this.from ? 3 : 1)
    this.aim()
    if (!this.drawn && !this.from)
      this.c?.forEach((c) => {
        c.x = c.to
      })
    this.drawn = true
    if (isStill())
      this.c?.forEach((c) => {
        c.x = c.to
      })
    this.place()
    this.draw()
    this.kick()
  }
  // On the way from one screen to the next the canvas keeps the larger size and is only scaled, so it stays sharp.
  private place() {
    const s = this.canvas.style
    s.maskImage = this.from ? `radial-gradient(closest-side, #000 ${100 / REACH + 1}%, transparent 88%)` : ''
    if (!this.from) {
      s.transform = ''
      return
    }
    const e = 1 - (1 - this.f) ** 3,
      b = this.root.getBoundingClientRect(),
      x = this.from.x - b.left - this.R,
      y = this.from.y - b.top - this.R
    s.transform = `translate(${x * (1 - e)}px,${y * (1 - e)}px) scale(${(this.from.R + (this.R - this.from.R) * e) / this.big})`
    this.mini = this.from.mini + ((this.o.mini ? 1 : 0) - this.from.mini) * e
  }
  protected step(dt: number) {
    let busy = false
    const v0 = this.a.v
    if (this.from) {
      this.f = Math.min(1, (performance.now() - this.t0) / 560)
      if (this.f >= 1) {
        this.from = null
        delete this.root.dataset.fly
        this.measure()
      } else busy = true
      this.place()
    }
    busy = go(this.a, dt, this.o.held != null ? 0.16 : 0.34, 0.78, 0.0006) || busy
    this.s.v += (this.a.v - v0) * -0.1
    this.s.x = Math.max(-0.3, Math.min(0.3, this.s.x)) // the edge is left behind, then swings
    busy = go(this.s, dt, 0.4, 0.2, 0.0012) || busy
    this.st.to = Math.min(0.16, Math.abs(this.a.v) * 0.022)
    busy = go(this.st, dt, 0.2, 0.7, 0.001) || busy
    busy = go(this.g, dt, 0.3, 0.8) || busy
    busy = go(this.press, dt, 0.22, 0.7) || busy
    for (const c of this.c ?? []) busy = go(c, dt, 0.4, 1, 0.002) || busy
    return busy
  }
  protected draw() {
    if (!this.w || !this.c) return
    const k = this.w / 2,
      mini = this.from ? this.mini : this.o.mini ? 1 : 0,
      gr = 0.19 * this.g.x * (1 + this.press.x * 0.1)
    this.o.onMove?.(this.a.x, this.R)
    if (this.gl && this.u && !this.lost) {
      const { gl, u } = this
      gl.uniform3f(u('uDial'), k, k, this.big)
      gl.uniform3f(u('uC'), this.c[0].x, this.c[1].x, this.c[2].x)
      gl.uniform1f(u('uMini'), mini)
      gl.uniform4f(u('uLiq'), Math.max(0, this.a.x), this.s.x, this.s.x * 0.45, this.phase)
      gl.uniform4f(u('uGrip'), this.a.x, gr, this.st.x, this.press.x)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    } else if (this.ctx) {
      // no WebGL: the same dial, drawn flat
      const x = this.ctx,
        d = this.dpr,
        R = this.big,
        rgb = `rgb(${this.c.map((c) => Math.round(c.x * 255))})`,
        hub = R * 0.455,
        wall = R * 0.865
      x.setTransform(d, 0, 0, d, 0, 0)
      x.fillStyle = this.pal.ground
      x.fillRect(0, 0, this.w, this.w)
      x.translate(k, k)
      const disc = (r: number, f: string) => {
        x.beginPath()
        x.arc(0, 0, r, 0, 7)
        x.fillStyle = f
        x.fill()
      }
      x.shadowColor = 'rgba(10,60,70,.35)'
      x.shadowBlur = R * 0.2
      x.shadowOffsetX = R * 0.08
      x.shadowOffsetY = R * 0.14
      disc(R, this.pal.ground)
      x.shadowColor = 'transparent'
      disc(wall, this.pal.dark ? 'rgba(0,0,0,.3)' : 'rgba(10,60,70,.12)')
      x.beginPath()
      x.moveTo(0, 0)
      x.arc(0, 0, wall, -Math.PI / 2, this.a.x - Math.PI / 2)
      x.fillStyle = rgb
      x.fill()
      disc(hub, this.pal.ground)
      x.lineWidth = 3
      x.strokeStyle = 'rgba(255,255,255,.8)'
      x.beginPath()
      x.arc(0, 0, R - 2, 0, 7)
      x.stroke()
      if (gr > 0.01) {
        x.beginPath()
        x.arc(Math.sin(this.a.x) * R * 0.835, -Math.cos(this.a.x) * R * 0.835, gr * R, 0, 7)
        x.fillStyle = 'rgba(255,255,255,.75)'
        x.shadowColor = 'rgba(10,60,70,.4)'
        x.shadowBlur = 10
        x.fill()
        x.shadowColor = 'transparent'
        x.stroke()
      }
    }
  }
  destroy() {
    const b = this.root.getBoundingClientRect()
    if (b.width)
      handoff = {
        x: b.left + b.width / 2,
        y: b.top + b.height / 2,
        R: b.width / 2,
        angle: this.a.x,
        grip: this.g.x,
        mini: this.o.mini ? 1 : 0,
        c: this.c?.map((c) => c.x),
        at: performance.now(),
      }
    super.destroy()
  }
}
