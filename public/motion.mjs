// One axis for one player. Time is sourced from SDK samples, never the render loop.
export const features=['head tilt','head turn','lip opening','mouth width']
const floor=[.009,.005,.006,.008]
export const clamp=x=>Math.min(1,Math.max(0,x))
const median = a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)]
const summary = rows => {
  const mid = features.map((_,i)=>median(rows.map(r=>r.p[i])))
  const noise=mid.map((m,i)=>Math.max(floor[i],1.483*median(rows.map(r=>Math.abs(r.p[i]-m)))))
  return {mid,noise}
}
export const MAX_GAP=260
export class Motion {
  constructor(){
    this.phase='rest'
    this.last=-Infinity
    this.rows=[]
    this.value=0
    this.progress=0
  }
  // A dropped stream may not finish a half-completed action.
  breakRun(){
    this.rows=[]
    this.progress=0
    this.since=null
    if(this.axis!==undefined) this.phase='release'
  }
  release(){
    this.breakRun()
    this.value=0
  }
  sample(at,p){
    if(!Number.isFinite(at)||at<=this.last) return false
    if(!Array.isArray(p)||p.length!==4||!p.every(Number.isFinite)) {this.breakRun(); return false}
    const dt=at-this.last
    if(dt>MAX_GAP) this.breakRun()
    this.last=at
    if(this.phase==='rest'||this.phase==='reach') {
      this.rows.push({at,p})
      const rest=this.phase==='rest'
      const duration=rest?1450:720
      while(this.rows.length>1 && this.rows[1].at<=at-duration) this.rows.shift()
      const span=at-this.rows[0].at
      if(rest) this.progress=clamp(span/duration)
      if(this.rows.length<8 || span<duration) return true
      const {mid,noise}=summary(this.rows)
      if(rest){
        this.base=mid
        this.noise=noise
        this.rows=[]
        this.phase='reach'
        this.progress=0
      } else {
        const scores=mid.map((m,i)=>Math.abs(m-this.base[i])/Math.max(noise[i],this.noise[i]))
        const i=scores.indexOf(Math.max(...scores))
        this.progress=clamp(scores[i]/5)
        if(scores[i]>=5){
          this.axis=i
          this.delta=mid[i]-this.base[i]
          this.release()
        }
      }
      return true
    }
    const x=(p[this.axis]-this.base[this.axis])/this.delta
    if(this.phase==='release'){
      // Require a confirmed rest before a new wing. A stuck gesture can't play twice.
      if(Math.abs(x)<.28) this.since??=at
      else this.since=null
      this.progress=this.since===null?0:clamp((at-this.since)/320)
      if(this.progress===1) {this.phase='play';this.value=0;this.progress=0}
      return true
    }
    this.value+=(clamp(x)-this.value)*(1-Math.exp(-dt/82))
    return true
  }
}
