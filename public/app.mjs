import {cast,Wing} from './game.mjs'
import {Motion,features,MAX_GAP} from './motion.mjs'
import {scene,place} from './theatre.mjs'

const $=id=>document.getElementById(id)
const write=(el,v)=>{if(el.textContent!==v)el.textContent=v}
const talk=s=>write($('announce'),s)
const panels=['left','right'].map((id,i)=>{
 const p=$(id),q=s=>p.querySelector(s)
 return {state:q('.state'),button:$('p'+i),key:q('kbd'),label:q('button span'),pin:q('.pin'),zone:q('.zone')}
})
const settings=name=>document.querySelector('input[name="'+name+'"]:checked').value
const side=i=>i?'Right':'Left'
let wings,act=0,duet=true,step=false,interval=0,bowing=false,over=false,bridge=null,cam=null
let nextScene,frames=0,dropouts=0,locks=0,previous=0
const soloIndex=()=>wings[0].locked?1:0
const cameraAt=i=>!!cam && (duet?i===0:i===soloIndex())
const modal=()=>!!document.querySelector('dialog[open]')
const busy=()=>bowing||over||modal()||document.hidden
const percent=x=>Math.round(100*x)+'%'
const announceMode=()=>cast[act].name+'. '+$('guide').textContent
$('still').checked=matchMedia('(prefers-reduced-motion: reduce)').matches
if(location.hostname==='127.0.0.1' && location.protocol==='http:'){
  fetch('/api/info').then(r=>r.ok?r.json():null).then(x=>{if(x?.version==='3.5.0')bridge=x}).catch(()=>{})
}
function configure(){
 duet=settings('players')==='duet'
 step=settings('strategy')==='step'||$('still').checked
 document.body.classList.toggle('quiet',$('still').checked)
}
function instructions(){
 if(over)return 'The camera is off. Save the illustrated playbill or start a new show.'
 if(bowing)return cast[act].text
 if(cam&&step&&duet)return 'Move to steer the left wing. Every press of Space takes the right wing one step closer.'
 if(cam)return duet?'Steer the left wing with your movement. Your partner plays the right wing with Space.':'Land one wing at a time. Rest between wings to take the next turn.'
 if(step)return duet?'Tap A and Space to move each wing one step. Both land automatically in their striped bands.':'Tap Space for each step. Land the left wing first, then the right.'
 return duet?'Tap once to glide, then again inside the striped band. Play both wings or share the keys.':'Tap Space to glide. Tap again inside the band. Land the left wing first, then the right.'
}
function openScene(n){
 clearTimeout(nextScene)
 act=n;bowing=false;over=false
 $('finish').hidden=true;$('message').hidden=true
 $('art').classList.remove('awake')
 $('art').innerHTML=scene(act)
 $('act').textContent='Act '+cast[act].numeral
 $('name').textContent=cast[act].name
 $('again').disabled=false
 $('camera').disabled=false
 wings=cast[act].targets.map((t,i)=>{
  panels[i].zone.style.left=percent(t)
  return new Wing(t)
 })
 if(cam){cam.motion.release();cam.recent=0}
 paint()
 talk(announceMode())
}
function paintWing(w,i){
 const ui=panels[i], c=cameraAt(i)
 const waiting=(!duet&&soloIndex()!==i&&!w.locked)
 place($('wing'+i),act,w)
 ui.pin.style.left=(w.position*100)+'%'
 let label,desc
 if(w.locked){label='✓  Landed';desc='In place'}
 else if(waiting){label='Next wing';desc='Waiting'}
 else if(c){
   label=cam.waiting?'Tracking paused':cam.motion.phase!=='play'?'Calibrating':w.aligned?'Hold here':w.position<w.target?'Move a little more':'Ease back'
   desc=w.aligned?'In the band':percent(w.position)+' of range'
 }else{
   label=(step?'Move':w.gliding?'Land':'Start')+' '+side(i).toLowerCase()+' wing'
   desc=w.aligned?'In the band':w.gliding?(w.position<w.target?'Before band':'Past band'):w.position===0?'Ready':'Paused'
 }
 write(ui.state,desc)
 write(ui.label,label)
 ui.button.classList.toggle('ready',!w.locked&&w.aligned)
 ui.button.classList.toggle('track',!w.locked&&c)
 ui.button.classList.toggle('secured',w.locked)
 ui.button.disabled=!!(w.locked||waiting||c||over||bowing)
 ui.key.hidden=ui.button.disabled
 write(ui.key,i||!duet?'Space':'A')

}
function paint(){
 wings.forEach(paintWing)
 write($('guide'),instructions())
}
function land(i,fromCamera=false){
 if(fromCamera)locks++
 talk(side(i)+' wing landed.')
 if(wings.every(w=>w.locked)){
  bowing=true
  $('art').classList.add('awake')
  $('message').hidden=false
  write($('message'),cast[act].text)
  $('again').disabled=true
  talk('Both wings landed. '+cast[act].text)
  if(act===cast.length-1 && cam)stopCamera()
  $('camera').disabled=!cam
  nextScene=setTimeout(()=>{
    if(act<cast.length-1)openScene(act+1)
    else{
      over=true;bowing=false
      $('message').hidden=true;$('finish').hidden=false
      write($('endText'),locks?'You landed '+locks+' '+(locks===1?'wing':'wings')+' with SmartSpectra. Camera off.':'Three flights, six wings. The spark made it home.')
      paint()
      if(!modal())$('replay').focus({preventScroll:true})
      talk('Show complete. '+$('endText').textContent)
    }
  },3600)
 }else if(fromCamera&&cam&&!duet)cam.motion.release()
 paint()
}
function press(i){
 if(busy()||cameraAt(i)||wings[i].locked||(!duet&&i!==soloIndex()))return
 const w=wings[i]
 w.press(step)
 if(w.locked)land(i)
 else {
  paintWing(w,i)
  talk(side(i)+(w.gliding?' gliding.':step?' moved one step.':' paused.'))
 }
}
function pause(){
 if(!wings)return
 for(const w of wings)w.cancel()
 if(cam){cam.motion.breakRun();cam.recent=0}
 paint()
}
function animate(now){
 const elapsed=now-previous
 previous=now
 if(!busy()){
  if(cam&&cam.recent&&now-cam.recent>MAX_GAP)lost('Signal paused. Return to a comfortable rest.')
  wings.forEach((w,i)=>{
   if(!w.gliding)return
   const was=w.aligned
   w.tick(elapsed)
   if(was!==w.aligned)talk(side(i)+(w.aligned?' in the band.':' outside the band.'))
   paintWing(w,i)
  })
 }
 requestAnimationFrame(animate)
}
function notice(msg){
 $('notice').hidden=!msg
 write($('notice'),msg||'')
}
function lost(message,reset=false){
 if(!cam)return
 if(!cam.waiting&&cam.recent)dropouts++
 cam.waiting=true
 cam.recent=0
 cam.motion.breakRun()
 if(reset)cam.motion.last=-Infinity
 wings.forEach((w,i)=>{if(cameraAt(i)&&!w.locked)w.cancel()})
 write($('source'),'SmartSpectra · Waiting')
 write($('phase'),'SmartSpectra · Waiting')
 write($('prompt'),message)
 write($('detail'),frames+' valid samples · '+dropouts+' pauses')
 $('meter').value=0
 paint()
}
function frame(data){
 if(!cam||busy())return
 const m=cam.motion
 if(!m.sample(data.at,data.pose))return
 if(m.phase!=='play')wings.forEach((w,i)=>{if(cameraAt(i)&&!w.locked)w.cancel()})
 frames++
 cam.recent=performance.now()
 cam.waiting=false
 const i=duet?0:soloIndex(),w=wings[i]
 const stage=m.phase
 const info={
  rest:['1 / 3   ·   Rest','Look ahead and relax for a moment.'],
  reach:['2 / 3   ·   Choose a movement','Gently tilt your head or open your lips a little. Keep it comfortable and steady.'],
  release:['3 / 3   ·   Return to rest','Return to your starting pose to take control.'],
  play:[w.locked?'Wing landed':side(i)+' wing   ·   '+features[m.axis],w.locked?'Your partner can take as long as they need.':w.aligned?'Hold here for a moment.':'Repeat your movement to reach the band at '+percent(w.target)+'.']
 }[stage]
 if($('phase').textContent!==info[0])talk(info.join('. '))
 write($('phase'),info[0])
 write($('prompt'),info[1])
 write($('source'),'SmartSpectra 3.5 · Live')
 write($('detail'),data.points+' points · '+frames+' samples · '+dropouts+' pauses')
 if(stage==='play'&&!w.locked){
   w.motion(data.at,m.value)
   if(w.locked){land(i,true);return}
 }
 $('meter').value=stage==='play'?m.value:m.progress
 paintWing(w,i)
}
function updateCamera(){
 $('camera').classList.toggle('on',!!cam)
 $('mode').classList.toggle('active',!!cam)
 document.body.classList.toggle('sensing',!!cam)
 $('live').hidden=!cam
 $('camera').disabled=!!(!cam&&(bowing||over))
 write($('camera').querySelector('span'),cam?'Stop camera':'Use camera')
 write($('source'),cam?'SmartSpectra · Starting':locks?'Camera off · Keyboard':'Practice · Camera off')
 paint()
}
const post=(path,opts)=>fetch('/api/'+path,{method:'POST',...opts})
function stopCamera(reason){
 if(!cam)return
 const current=cam
 cam=null
 current.source.close()
 clearInterval(interval)
 post('stop'+current.query,{keepalive:true}).catch(()=>{})
 $('meter').value=0
 for(const item of ['phase','prompt','detail'])write($(item),'')
 updateCamera()
 if(reason)notice(reason)
}
function enable(){
 $('allow').disabled=!$('agree').checked||!bridge||!(bridge.hasKey||$('key').value.trim())
}
function askCamera(){
 if(cam){stopCamera();$('camera').blur();return}
 if(over||bowing)return
 pause()
 $('agree').checked=false
 $('key').value=''
 $('camerr').hidden=true
 $('keyPanel').hidden=!bridge
 $('offline').hidden=!!bridge
 $('env').hidden=!bridge?.hasKey
 $('keyLabel').hidden=!!bridge?.hasKey
 enable()
 $('connect').showModal()
}
let attempt=0
async function begin(){
 if($('allow').disabled||!$('agree').checked||!bridge||cam||document.hidden)return
 const id=++attempt
 $('allow').disabled=true
 try{
   const request=post('start',{headers:{'Content-Type':'application/json'},body:JSON.stringify({consent:true,apiKey:$('key').value.trim()})})
   $('key').value=''
   const result=await (await request).json()
   if(!result.token)throw Error(result.error||'Restart the local server and try again.')
   const query='?token='+encodeURIComponent(result.token)
   if(id!==attempt||document.hidden||!$('connect').open||!$('agree').checked){
      post('stop'+query).catch(()=>{})
      return
   }
   $('connect').close()
   $('camera').blur()
   notice('')
   frames=0;dropouts=0
   const source=new EventSource('/api/stream'+query)
   cam={source,query,motion:new Motion(),waiting:true,recent:0}
   if((duet&&wings[0].locked)||over)openScene(act)
   updateCamera()
   lost('Starting your local camera…')
   const fail=message=>{if(cam?.source===source)stopCamera(message)}
   interval=setInterval(()=>post('ping'+query).then(r=>{if(!r.ok)fail('Camera connection expired.')}).catch(()=>fail('Camera connection lost.')),3000)
   source.onmessage=e=>{
     if(cam?.source!==source)return
     const item=JSON.parse(e.data)
     if(item.type==='wait'){
       write($('source'),'SmartSpectra · Waiting')
       lost(item.message,item.reset)
     }else if(item.type==='frame')frame(item)
     else if(item.type==='error')fail(item.message)
   }
   source.onerror=()=>fail('The local camera connection closed. Try again.')
 }catch(error){
   write($('camerr'),error.message)
   $('camerr').hidden=false
 }finally{enable()}
}
$('key').oninput=$('agree').onchange=enable
$('allow').onclick=begin
$('camera').onclick=askCamera
$('recalibrate').onclick=()=>{
 $('recalibrate').blur()
 if(!cam)return
 cam.motion=new Motion()
 lost('Look ahead at rest for a moment.')
}
$('connect').onclose=()=>{$('camera').blur();$('privacy').blur();attempt++;$('key').value='';$('agree').checked=false}
$('help').onclick=()=>{pause();$('how').showModal()}
$('settings').onclick=()=>{pause();$('options').showModal()}
$('options').onclose=()=>{configure();paint();talk(instructions());$('settings').blur()}
$('privacy').onclick=()=>{
 if(cam)stopCamera()
 pause()
 $('camtitle').textContent='Camera & privacy'
 $('keyPanel').hidden=true;$('offline').hidden=true
 $('connect').showModal()
}
$('connect').addEventListener('close',()=>write($('camtitle'),'Play with a movement'))
for(const b of document.querySelectorAll('dialog .close, dialog .closeThis'))b.onclick=()=>b.closest('dialog').close()
panels.forEach((p,i)=>p.button.onclick=()=>press(i))
$('again').onclick=()=>{if(!bowing&&!over){openScene(act);$('again').blur()}}
$('replay').onclick=()=>{locks=0;notice('');openScene(0)}
$('how').onclose=()=>$('help').blur()
document.addEventListener('keydown',e=>{
 if(modal()||e.altKey||e.metaKey||e.ctrlKey)return
 if(e.key==='Escape'&&cam){stopCamera();return}
 if(e.code!=='KeyA'&&e.code!=='Space')return
 if(busy())return
 if(e.code==='Space'&&e.target.matches('button:focus-visible')&&!e.target.closest('.deck'))return
 e.preventDefault()
 if(!e.repeat)press(duet?(e.code==='KeyA'?0:1):soloIndex())
})
function leave(){
 attempt++
 if($('connect').open)$('connect').close()
 stopCamera('Camera stopped because you left the show. Connect again when ready.')
 pause()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
addEventListener('pagehide',leave)
$('poster').onclick=()=>{
 const art=scene(0).replace('</svg>',`<rect x="390" y="370" width="420" height="76" rx="8" fill="#102b36"/><g fill="#fff1b6" text-anchor="middle" font-family="Georgia,serif"><text x="600" y="408" font-size="32">One Wing Each</text><text x="600" y="432" font-size="14" letter-spacing="2">MOTH   ✦   KINGFISHER   ✦   FIREBIRD</text></g></svg>`)
 const url=URL.createObjectURL(new Blob([art],{type:'image/svg+xml'}))
 const a=document.createElement('a')
 a.href=url;a.download='One-Wing-Each.svg'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
configure()
openScene(0)
requestAnimationFrame(animate)
