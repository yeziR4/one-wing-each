import {clamp, MAX_GAP} from './motion.mjs'
export const cast=[
 {name:'The moon moth', numeral:'I',targets:[.76,.62], text:'A moth carries the first spark.'},
 {name:'The kingfisher', numeral:'II',targets:[.48,.76], text:'A kingfisher takes it over the river.'},
 {name:'The firebird', numeral:'III',targets:[.65,.48], text:'A firebird lights the morning sky.'}
]
export class Wing {
  constructor(target){
    this.target=target
    this.position=0
    this.direction=1
    this.locked=false
    this.cancel()
  }
  cancel(){
    this.gliding=false
    this.since=null
    this.last=null
    this.dwell=0
  }
  get distance(){return Math.abs(this.position-this.target)}
  get aligned(){return this.distance<=.119}
  lock(){
    this.cancel()
    this.position=this.target
    this.locked=true
  }
  motion(at,pos){
    if(this.locked||!Number.isFinite(at))return
    if(!Number.isFinite(pos)){this.cancel();return}
    if(this.last!==null&&at<=this.last)return
    if(this.last!==null&&at-this.last>MAX_GAP)this.cancel()
    this.last=at
    this.position=clamp(pos)
    if(!this.aligned){this.since=null;this.dwell=0;return}
    this.since??=at
    this.dwell=clamp((at-this.since)/440)
    if(this.dwell===1)this.lock()
  }
  press(step=false){
    if(this.locked)return
    if(step){
      this.gliding=false
      this.position=clamp(this.position+.1*this.direction)
      if(this.position>=.99||this.position<=.01)this.direction*=-1
      if(this.aligned)this.lock()
    }else if(this.gliding){
      this.gliding=false
      if(this.aligned)this.lock()
    }else this.gliding=true
  }
  tick(dt){
    if(this.locked||!this.gliding)return
    this.position+=this.direction*Math.min(dt,80)/3000
    if(this.position>=1||this.position<=0){
      this.position=clamp(this.position)
      this.direction*=-1
    }
  }
}
