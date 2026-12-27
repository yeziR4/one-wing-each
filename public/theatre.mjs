// Original cut-paper scenery. Every moving part is a separate, jointed SVG group.
const times=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const group=(t,p)=>'<g transform="'+t+'">'+p+'</g>'
const path=(d,c,a='')=>'<path d="'+d+'" fill="'+c+'" '+a+'/>'
const dot=(x,y,r,c,a='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" '+a+'/>'
const line=(d,c,w=1,a='')=>path(d,'none','stroke="'+c+'" stroke-width="'+w+'" '+a)
const star=(x,y,r,c)=>group('translate('+x+' '+y+') scale('+r+')',path('M0-1Q.08-.08.73 0Q.08.08 0 1Q-.08.08-.73 0Q-.08-.08 0-1',c))
const mirror=(body)=>body+group('translate(1200 0) scale(-1 1)',body)
const gold='#ffdb8b', cream='#fff1b6', ink='#102b36'
const defs=`<defs>
<linearGradient id="sky" x2="0" y2="1"><stop stop-color="#102634"/><stop offset=".6" stop-color="#226068"/><stop offset="1" stop-color="#fc9b5f"/></linearGradient>
<linearGradient id="sky1" x2="0" y2="1"><stop stop-color="#222346"/><stop offset=".7" stop-color="#766083"/><stop offset="1" stop-color="#ffc083"/></linearGradient>
<linearGradient id="sky2" x2="0" y2="1"><stop stop-color="#632f49"/><stop offset=".68" stop-color="#db7356"/><stop offset="1" stop-color="#ffc775"/></linearGradient>
<radialGradient id="sun"><stop stop-color="#fff6ce"/><stop offset=".76" stop-color="#ffe8a1"/><stop offset="1" stop-color="#ffca78"/></radialGradient>
<radialGradient id="halo"><stop stop-color="#f9c260" stop-opacity=".55"/><stop offset="1" stop-color="#ffb844" stop-opacity="0"/></radialGradient>
<linearGradient id="fold" x2="1" y2=".05"><stop stop-color="#081e29"/><stop offset=".47" stop-color="#153e44"/><stop offset=".72" stop-color="#245354"/><stop offset="1" stop-color="#0b2936"/></linearGradient>
<linearGradient id="brass" x2="1" y2=".5"><stop stop-color="#a65d38"/><stop offset=".38" stop-color="#ffe392"/><stop offset=".6" stop-color="#f4bc5f"/><stop offset="1" stop-color="#934928"/></linearGradient>
<pattern id="paper" width="158" height="158" patternUnits="userSpaceOnUse"><rect width="100%" height="100%" filter="url(#grain)" opacity=".16"/></pattern>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".7" numOctaves="3" stitchTiles="stitch"/></filter>
<pattern id="lines" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(42)"><path d="M0 0V6" stroke="#fff6ce" opacity=".18" stroke-width="1.4"/></pattern>
</defs>`
function drapes(){
  const trim=times(26,i=>dot(0,0,1.7,'#bd7b48','transform="translate('+(213-i*3.95)+' '+(9+i*14-i*i*.193)+')"'))
  const panel=path('M0 0H232Q218 160 93 246Q130 292 174 470H0Z','#081f2b')+
    times(6,i=>path('M'+(229-i*39)+' -10 Q'+(218-i*34)+' 154 '+(90-i*17)+' 246 Q'+(127-i*25)+' 292 '+(165-i*29)+' 470 H'+(130-i*29)+' Q'+(100-i*19)+' 316 '+(74-i*17)+' 246 Q'+(191-i*34)+' 144 '+(184-i*39)+' -10Z','url(#fold)'))+
    line('M224 -10 Q216 153 87 245 Q130 295 168 470','#e7ab5b',2.2)+
    line('M215 -10 Q205 145 81 245 Q118 300 156 470','#a6764e',1.3)+
    line('M0 213Q41 244 92 239 M0 220Q46 251 94 246 M0 226Q46 256 94 251','url(#brass)',5)+
    line('M86 241Q136 269 101 296Q84 308 78 295Q72 284 98 276Q121 270 126 306','url(#brass)',3)+
    group('translate(126 305) rotate(-8)',dot(0,0,8,'url(#brass)')+path('M-4 5Q-18 20 -12 46Q1 54 12 46Q17 23 4 5Z','url(#brass)')+line('M-9 14H9M-10 18H10',ink,2))
  return mirror(panel)
}
function plant(x,y,k,tilt,color,light){
  let leaves=line('M0 0Q-8 -50 0 -128',color,3)
  for(let i=0;i<6;i++){
    const leaf=path('M0 0Q-27 -2 -37 -39Q-5 -34 0 0',color)+line('M0 0Q-14 -19 -29 -30',light,1.25)
    leaves+=group('translate(-3 '+(-14-i*18)+') scale('+(i%2?1:-1)+' 1) rotate('+(17-i*7)+')',leaf)
  }
  return group('translate('+x+' '+y+') rotate('+tilt+') scale('+k+')',leaves)
}
function daisy(x,y,r,hot){
  return group('translate('+x+' '+y+') scale('+r+')', times(8,i=>group('rotate('+i*45+')',path('M0 0Q-16-20 0 -28Q16 -20 0 0',hot)))+dot(0,0,9,ink)+dot(0,0,4,gold))
}
function garden(){
  const bush=path('M0 414Q130 340 220 414Q327 456 424 455L445 466H0Z','#0a242b')+
    plant(157,448,1.31,18,'#0b2d35','#226264')+plant(216,465,1,32,'#103e43','#327675')+
    plant(255,471,.72,55,'#0c2b36','#286165')+plant(177,490,.96,-21,'#205358','#448984')+
    plant(318,469,.53,53,'#0b3038','#2d6765')+plant(392,474,.48,68,'#153b42','#43706b')+
    daisy(158,398,.7,'#ed7047')+daisy(235,436,.74,'#ffb650')+daisy(309,425,.46,'#f68551')+
    daisy(375,451,.4,'#e39148')+
    times(8,i=>dot(150+i*26,422+18*Math.sin(i*2.7),2.5,cream))
  return mirror(bush)
}
function sky(act){
  let seed=817+act
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const moon=dot(600,221,326,'url(#halo)')+
    times(3,i=>dot(600,221,165+14*i,'none','stroke="#ffc375" stroke-width="'+(i===0?1.4:.7)+'" opacity=".55"'))+
    times(72,i=>group('rotate('+i*5+' 600 221)',line('M600 22v'+(i%3?4:12),gold,1,'opacity=".7"')))+
    dot(600,221,153,'url(#sun)')+dot(600,221,148,'none','stroke="#f29b5f" opacity=".5"')
  const clouds=path('M146 320Q310 303 323 316T489 333Q393 352 302 347T146 372 M705 303Q844 289 864 298T1101 275L1032 323Q936 312 878 326T705 303','#ffd782','opacity=".21"')+
    line('M725 329H832 M857 333H1013M237 355H471 M318 362H390 M155 302H327 M808 105H1005 M927 99H1040','#fbdf9e',1,'opacity=".45"')
  const hills=path('M0 405L180 355L270 378L359 346L466 389L554 395L625 369L695 385L892 325L1024 361L1200 310V460H0Z','#20515a','opacity=".65"')+
   path('M0 420L146 365L298 407L391 383L494 416L640 398L748 423L918 367L970 386L1200 340V460H0Z','#133947','opacity=".87"')+
   path('M0 411Q163 368 395 429Q563 466 800 430Q947 421 1200 341V460H0Z','#0e2a33')
  const stars=times(155,()=>{const x=90+rand()*1020,y=rand()*377;return Math.hypot(x-600,y-221)<172?'':dot(x,y,.4+rand()*1.6,cream,'opacity="'+(.28+rand()*.67)+'"')})+
    mirror([[259,163,9],[213,288,6],[338,77,13],[464,50,7],[391,364,7],[267,250,14],[533,410,5]].map(([x,y,r])=>star(x,y,r,cream)).join(''))
  const hang=mirror([244,308,415].map((x,i)=>{
    const h=[98,49,102][i]
    return line('M'+x+' 0v'+h,'#deb673',1)+dot(x,h-16,2,gold)+star(x,h,11,gold)+dot(x,h,16,'none','stroke="#df9e52" stroke-width=".8"')
  }).join(''))
  return '<rect width="1200" height="460" fill="url(#sky'+(act||'')+')"/>'+stars+moon+clouds+hills+hang
}
function moth(c,a,b){
  const top='M0 1 C-38-91 -141-126 -231-117 Q-225-23 -165 5 Q-118 25 -73 25 Q-22 22 0 1Z'
  const tail='M-6 7 Q-31 94-91 89 Q-111 93-115 116 T-159 167 Q-129 137-139 101 Q-153 88-169 59 Q-184 12-123-5Z'
  const pupil=(x,y,k)=>group('translate('+x+' '+y+') rotate(32) scale('+k+')',
    dot(0,0,29,ink)+dot(0,0,25,a)+dot(0,0,19,ink)+path('M-13-13 Q13-10 9 13 Q-10 10-13-13',cream)+dot(-4,-4,5,ink))
  return path(tail,ink)+path('M-16 8Q-31 74-95 81Q-123 82-124 115L-127 93Q-164 60-161 36Q-150-2-119 4Z',c)+
    path('M-16 14Q-53 32-51 63Q-71 68-95 68Q-131 63-144 28Z',b)+
    line('M-19 12Q-74 61-117 75M-34 22L-127 39M-37 22Q-86 20-135 73',ink,3)+pupil(-88,45,.67)+
    times(6,i=>dot(-148+12*i,55+i*6-i*i*.55,3.1,cream))+
    path(top,ink)+path('M-12-4Q-74-116-220-107Q-193 27-36 9Z',c)+
    path('M-12-4 Q-84-88 -197-95Q-156 -8 -12-4',b)+
    path('M-44-30 Q-105-74 -174-76 Q-134-18 -44-30',a)+
    path('M-28-9Q-114 -20-191-74Q-127-12-68-10Z',ink)+
    times(7,i=>{const x=-202+23*i,y=-95+1.19*i*i;return line('M-7 -1Q'+(x*.66)+' '+(y*.26)+' '+x+' '+(y-10),ink,2)})+
    line('M-12-3Q-71-71-195-88M-21 3Q-160 20-208-92',gold,2)+
    times(8,i=>dot(-198+i*14,-70+21*i-1.56*i*i,i%2?3:4,cream))+
    pupil(-137,-55,1.14)+star(-186,-86,10,cream)+star(-78,-24,10,gold)+
    star(-139,29,8,gold)+line('M-162 59Q-152 82-132 97L-134 122',gold,1.6)
}
function feathers(c,a,b,fire){
  let s=''
  const count=fire?10:8
  for(let i=0;i<count;i++){
    const d=fire?'M-4 5C-71 48 -111-12 -203-6Q-263-1-278-36Q-242-19-203-45Q-141-82 -4-20Z':'M0 0Q-136 34 -247-28 Q-137 -69 0-36Z'
    s+=group('rotate('+((fire?29:19)-i*(fire?8:10))+') scale('+(1-i*.053)+' 1)',
      path(d,ink)+group('translate(0 -6) scale(.955 .73)',path(d,i%2?c:b))+
      line('M-36 -20 Q-124 -6 -225 -26',a,3)+
      times(5,j=>dot(-199+17*j,-26+2*j,2.9,cream))+(fire?star(-215,-15,9,gold):''))
  }
  return s+path('M-2 0Q-81 78-137 11Q-163 -36-112 -74Q-55-89 -2-21Z',ink)+
    path('M-11-5Q-106 66-136-14Q-126 -90 -43-51Z',b)+
    times(5,i=>group('rotate('+(i*16-28)+')',path('M-10 -3Q-49-42-125 -17Q-67 11 -10 -3',c,'stroke="'+ink+'" stroke-width="3"')+star(-93,-13,7,a)))+
    dot(-46,-9,19,ink)+star(-46,-9,15,cream)
}
function center(i){
  if(i===0)return mirrorBody(line('M0-32Q-16-97-42-83Q-51-75-39-73',ink,3)+dot(-41,-74,4,ink)+
    times(3,j=>line('M-7 '+(j*10-9)+'l-12 '+(j*9-11)+' -6 '+(j*4-4),ink,2.4)))+
    path('M0-42Q30-17 0 81Q-30-17 0-42',ink)+dot(0,-31,12,ink)+
    times(5,j=>line('M-8 '+(j*12-5)+'q8 5 16 0',gold,2.2))+star(0,-21,7,cream)
  const tail=i===1?'M0 0L-45 114L-7 95L0 133L7 95L45 114Z':'M0 6 Q-91 133 -27 148Q-71 80 0 173Q71 80 27 148Q91 133 0 6Z'
  return path(tail,ink)+group('scale(.79 .86)',path(tail,'#d56838'))+
    path('M-25-41Q0-100 35-49L93-20L25-26Q46 19 0 94Q-51 22-25-41',ink)+
    path('M-5-27Q32-36 19-4Q17 32 0 66Q-39-12-5-27',i===2?'#ff9443':'#36a29d')+
    dot(16,-46,7,cream)+dot(18,-46,3,ink)+star(-4,0,15,gold)+star(0,42,6,gold)+
    (i===2?path('M-21-48L-69-112L-20-82L-22-125L0-89L24-111L13-55Z',ink)+star(-10,-82,10,gold):'')
}
const mirrorBody=p=>p+group('scale(-1 1)',p)
export function scene(i){
  const wing=i===0?moth:(...c)=>feathers(...c,i===2)
  const sides=[['#2c978e','#fff0a9','#88d9bb'],['#e45c34','#ffedb0','#ffab44']]
  return `<svg id="scene" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 460" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${defs}${sky(i)}
  <g transform="translate(600 211)"><g id="flight">
    ${sides.map((c,k)=>`<g transform="scale(${k? -1:1} 1)"><g id="wing${k}"><g class="flap">${wing(...c)}${dot(-7,0,6,'url(#brass)')}</g></g></g>`).join('')}
    ${center(i)}</g></g>
    ${garden()+drapes()}<rect width="1200" height="460" pointer-events="none" fill="url(#paper)"/>
    </svg>`
}
export function place(element,act,wing){
  const delta=(wing.target-wing.position)/wing.target
  const shift=act===1?-66:-102
  const angle=[7,38,-29][act]
  element.setAttribute('transform','translate('+(shift*delta).toFixed(1)+' '+((act===2?-50:27)*delta).toFixed(1)+') rotate('+(angle*delta).toFixed(1)+')')
}
