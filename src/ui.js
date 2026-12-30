import {mouseLook} from './mouse.js'
import {skies} from './climate.js'
import {depots,spot,clamp,PI} from './atlas.js'
import {formatTime} from './extras.js'
const icons={
 play:'M4 12h15m-6-6 6 6-6 6',
 pin:'M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z M15 10a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
 sliders:'M4 6h9m4 0h3M4 12h3m4 0h9M4 18h7m4 0h5M13 4v4h4V4zM7 10v4h4v-4zM11 16v4h4v-4z',
 back:'M20 12H4m6-6-6 6 6 6',
 flag:'M5 21V4m0 0h11l-2 4 2 4H5',
 power:'M12 2v9m-5-6a9 9 0 1 0 10 0',
 check:'m4 12 5 5L20 6',
 foot:'M12 4a1.6 1.6 0 1 1 3.2 0 1.6 1.6 0 1 1-3.2 0M5 13l2-4 5-2 4 5 4 1m-8-6-2 7 5 3 1 5M10 14l-2 4-5 2',
 auto:'M3 11l2-5h14l2 5m-18 0h18v8h-2v-2H5v2H3zM6 14h2m8 0h2M2 9h2m16 0h2',
 0:'M6 16a4 4 0 0 1 0-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7zM8 20h8',
 1:'M7 12a5 5 0 1 1 10 0 5 5 0 1 1-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 2:'M2 16h20M6 16a6 6 0 1 1 12 0M12 2v3M3 7l2 2m14 0 2-2M6 20h12',
 3:'M5 14a4 4 0 0 1 1-8 6 6 0 0 1 11 1 3.5 3.5 0 1 1 1 7M8 13l-2 6m7-6-3 8m8-8-2 6',
 4:'M3 6h8m3 0h5M7 10h15M2 14h11m3 0h4M5 18h12',
 5:'M21 14a9 9 0 0 1-11-11A9.4 9.4 0 1 0 21 14zM18 3v6m-3-3h6'
}
const icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[n]+'"/></svg>'
const get=id=>document.getElementById(id)
const row=(id,label,ic,tail='',cls='')=>'<button class="row '+cls+'" data-act="'+id+'">'+icon(ic)+'<span>'+label+'</span><small>'+tail+'</small></button>'
const key=t=>'<kbd>'+t+'</kbd>'
const heading=(a,b)=>'<button class="back" data-act="back">'+icon('back')+' Back</button><div class="eyebrow">'+a+'</div><h2>'+b+'</h2>'
const svgLogo='<svg viewBox="0 0 40 32" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linejoin="miter"><path d="M8 4v24M8 17 28 4M15 13l15 15"/></svg>'
export function hud(api){
 const {audio,game:g,settings:s,world:W,resize}=api
 const app=get('app')
 let releasedAt=-1000
 let mode='intro',page='root',hide=false,hold=0,now=0,dirty=true
 const isHost=false
 app.innerHTML='<div id="menu"><div id="brand">'+'<a href=credits.html target=_blank rel=noopener>'+svgLogo+' KAZEDRIFT</a></div><div id="panel"></div><div id="edition">KAZEDRIFT &nbsp; / &nbsp; KITANO EDITION</div><div id="meta"></div></div><div id="hud" hidden><div id="speedlines"></div><div id="area"></div><canvas id="minimap" width="156" height="156"></canvas><div id="wanted"></div><div id="trial"></div><div id="drift"></div><div id="readout"></div><div id="action"></div><div id="hint"></div></div><div id="flash"></div><div id="fps"></div><div id="note"></div>'
 const panel=get('panel'),menu=get('menu'),info=get('hud'),note=get('note'),area=get('area'),action=get('action'),read=get('readout'),driftBox=get('drift'),trialBox=get('trial'),speedlines=get('speedlines'),wantedBox=get('wanted')
 api.extras?.bindMinimap(get('minimap'))
 const blurb=()=>get('meta').innerHTML='<b>BMW M8</b><span>COMPETITION &nbsp; / &nbsp; WIDEBODY</span>'
 const save=()=>{if(api.qa)return;try{localStorage.setItem('meridian1',JSON.stringify(s))}catch{}}
 const notice=text=>{note.textContent=text;hold=2.25;note.classList.add('up')}
 const mouse=mouseLook(api,()=>mode==='play',notice,()=>{releasedAt=performance.now();pause()})
 function open(p='root'){
  dirty=true;page=p
  menu.hidden=false;info.hidden=true;get('fps').hidden=true;note.classList.remove('up')
  menu.classList.toggle('wide',p==='map')
  blurb()
  if(p==='root'){
   const init=mode==='intro'
   panel.innerHTML='<div class="eyebrow"><i></i>KITANO &nbsp; / &nbsp; JAPAN</div><h1>KAZEDRIFT</h1><div class="sub">FREE DRIVE &nbsp;/&nbsp; STREET EDITION</div>'+
     (init?row('d1','Drive Now','auto',key('Enter'),'primary')+row('play','Walk Around','foot'):row('play','Resume','play',key('Enter'),'primary')+(g.driving?row('exitcar','Exit Vehicle','foot'):'')+row('d1','Restart','back'))+
     row('trial','Time Trial','flag',api.extras?.stats.bestTrial?formatTime(api.extras.stats.bestTrial):'10 Gates')+
     row('map','Map','pin',init?depots[0][0]:spot(g.position.x,g.position.z))+
     row('climate','Weather',s.weather,skies[s.weather].name)+
     row('settings','Settings','sliders')+
     (isHost?'<button class="quit" data-act="exit">'+icon('power')+'Exit Game</button>':'')
  }else if(p==='climate'){
   panel.innerHTML=heading('ENVIRONMENT','Weather')+skies.map(({name},i)=>row('w'+i,name,i,s.weather===i?icon('check'):'',s.weather===i?'active':'')).join('')+
    '<p class="foot">Select a weather preset to preview it on the map immediately.</p>'
  }else if(p==='map'){
   const tip='Select a starting point. The BMW will move with you.'
   panel.innerHTML=heading('KITANO','Map')+'<div class="mapList">'+depots.map(([name],i)=>'<button class="row" data-act="d'+i+'"><em>0'+(i+1)+'</em><span>'+name+'</span>'+icon('play')+'</button>').join('')+'</div><p class="foot">'+tip+'</p><div id="chart"><canvas width="680" height="916"></canvas></div>'
   drawMap()
  }else if(p==='settings'){
   const bar=(k,title,lo,hi)=>'<label><span>'+title+'</span><output>'+Math.round(s[k]*100)+'%</output><input aria-label="'+title+'" type="range" data-id="'+k+'" min="'+lo+'" max="'+hi+'" value="'+Math.round(s[k]*100)+'"></label>'
   panel.innerHTML=heading('KAZEDRIFT','Settings')+'<div class="quality">'+['Low','High','Ultra'].map((t,i)=>'<button class="'+(s.quality===i?'active':'')+'" data-act="q'+i+'">'+t+'</button>').join('')+'</div>'+
    bar('ev','Brightness',60,165)+bar('sensitivity','Mouse',15,190)+bar('blur','Motion Blur',0,100)+bar('volume','Volume',0,100)+
    row('stats','Show FPS','sliders',s.showFps?'Yes':'No')+row('police','Police Pursuit','auto',s.policeEnabled!==false?'On':'Off')+row('records','Records','flag')+row('screen','Fullscreen','play',key('F11'))+row('keys','Controls','auto')
   for(const o of panel.querySelectorAll('input'))o.oninput=()=>{
    s[o.dataset.id]=o.value/100;o.previousElementSibling.value=o.value+'%';audio.volume(s.volume);dirty=true;save()
   }
  }else if(p==='records'){
   const st=api.extras?.stats||{topSpeed:0,totalKm:0,bestDrift:0,bestTrial:0,bestTrap:0}
   panel.innerHTML=heading('KAZEDRIFT','Records')+[
    ['Top Speed',Math.round(st.topSpeed)+' km/h'],
    ['Best Speed Trap',st.bestTrap?Math.round(st.bestTrap)+' km/h':'—'],
    ['Best Drift',st.bestDrift?st.bestDrift.toLocaleString()+' pts':'—'],
    ['Best Time Trial',st.bestTrial?formatTime(st.bestTrial):'—'],
    ['Total Driven',st.totalKm.toFixed(2)+' km'],
    ['Body Integrity',api.damage?api.damage.health+'%':'100%']
   ].map(([label,val])=>'<div class="keyrow"><span>'+label+'</span><b style="color:var(--mint);font-variant-numeric:tabular-nums">'+val+'</b></div>').join('')+
   '<p class="foot">Records are saved automatically on this device.</p>'
  }else if(p==='keys'){
   panel.innerHTML=heading('KAZEDRIFT','Controls')+[
    ['W A S D / Arrows','Move / Drive'],['Mouse','Look around'],['Shift','Sprint or Nitro (500+ km/h)'],['G','Drive Mode (Sport / Race / Drift)'],['U','Neon Underglow colors'],['V','Repair body damage'],['K','Photo snapshot (PNG)'],['F','Enter or exit BMW'],['C','Switch camera'],['Scroll','Camera distance'],['Space','Handbrake / Drift'],['E','Horn (hold)'],['R','Reset to road / Find BMW'],['T','Start or cancel Time Trial'],['Q','Cycle weather'],['L','Headlights'],['M','Map & fast travel'],['P','Weather menu'],['H','Hide HUD'],['Esc','Pause']
   ].map(([k,t])=>'<div class="keyrow">'+key(k)+t+'</div>').join('')
  }
 }
 function drawMap(){
  const chart=get('chart'),c=chart.querySelector('canvas'),a=c.getContext('2d')
  const loc=(x,z)=>[340+x*.229,458+z*.229]
  const gradient=a.createLinearGradient(0,0,680,916)
  gradient.addColorStop(0,'#17282c');gradient.addColorStop(1,'#202f32')
  a.fillStyle=gradient;a.fillRect(0,0,680,916)
  for(let z=-1880;z<1880;z+=20)for(let x=-1400;x<1400;x+=20){
    const [X,Z]=loc(x,z),h=W.height(x,z)
    if(h>2){a.fillStyle='rgba(128,163,143,'+clamp(h/430,.018,.4)+')';a.fillRect(X,Z,4.9,4.9)}
  }
  a.fillStyle='#45585a'
  for(const b of W.buildings){
    a.save();a.translate(...loc(b.x,b.z));a.rotate(-b.yaw);a.fillRect(-b.w*.115,-b.d*.115,b.w*.23,b.d*.23);a.restore()
  }
  for(const {pts,kind} of W.roads){
    a.beginPath();a.strokeStyle=kind==='main'?'#cbf7dd':'#89999b';a.lineWidth=kind==='main'?3.6:2
    for(const [x,z] of pts)a.lineTo(...loc(x,z));a.stroke()
  }
  for(let i=0;i<depots.length;i++){
    const [n,x,z]=depots[i],[X,Z]=loc(x,z),q=document.createElement('button')
    q.dataset.act='d'+i;q.textContent='0'+(i+1);q.title=n;q.ariaLabel=n;q.style.left=X/6.8+'%';q.style.top=Z/9.16+'%';chart.append(q)
  }
  for(const [o,c,r] of [[g.car,'#6cccf6',10],[g.driving?g.car:g.walk,'#fdf6d9',5]]){
    a.beginPath();a.fillStyle=c;a.arc(...loc(o.x,o.z),r,0,PI*2);a.fill()
  }
 }
 function resume(){
  if(!api.qa){audio.start();audio.volume(s.volume);audio.pause(false)}
  if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
  mode='play';hold=0;dirty=true;menu.hidden=true;info.hidden=hide
  g.keys.clear();api.refresh()
  now=0
  mouse.cancel();mouse.acquire()
 }
 function pause(p='root'){
  if(mode==='play'){
   mouse.cancel();g.keys.clear();audio.pause(true);api.extras?.sfx.setHorn(false)
   mode='pause';if(document.pointerLockElement)document.exitPointerLock()
  }
  open(p)
 }
 function command(id){
  if(id==='play')resume()
  if(id==='exitcar'){g.key('KeyF',true);g.key('KeyF',false);resume()}
  if(id==='trial'){api.extras?.startTrial();resume()}
  if(id==='back')open(page==='keys'||page==='records'?'settings':'root')
  if(['climate','map','settings','keys','records'].includes(id))open(id)
  if(/^w\d$/.test(id)){s.weather=+id[1];save();open('climate');api.refresh()}
  if(/^d\d$/.test(id)){if(g.jump(+id[1])!==false)resume()}
  if(/^q\d$/.test(id)){s.quality=+id[1];save();resize();open('settings');api.refresh()}
  if(id==='screen'){
    if(isHost)window.chrome.webview.postMessage('fullscreen-toggle')
    else if(document.fullscreenEnabled){
      const request=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
      request?.catch(()=>notice('Fullscreen unavailable'))
    } else notice('Fullscreen unavailable')
  }
  if(id==='stats'){s.showFps=!s.showFps;save();open('settings')}
  if(id==='police'){s.policeEnabled=s.policeEnabled===false;if(!s.policeEnabled)api.police?.clearWanted();save();open('settings')}
  if(id==='exit')window.chrome?.webview?.postMessage('exit')
 }
 function set(o,v){if(o.dataset.html!==v){o.dataset.html=v;o.innerHTML=v}}
 function sync(dt,fps){
  dirty=false
  if(mode!=='play')return
  now+=dt
  const drive=g.driving
  get('fps').hidden=!s.showFps||hide
  set(get('fps'),'<i></i>'+(fps||'—')+' FPS')
  if(hide)return
  hold-=dt
  if(hold<=0)note.classList.remove('up')
  set(area,icon('pin')+spot(g.position.x,g.position.z))
  if(wantedBox){
   const w=api.police?.wanted||0
   if(w>0){set(wantedBox,'<b>POLICE</b> '+'★'.repeat(w));wantedBox.classList.add('active')}
   else{set(wantedBox,'');wantedBox.classList.remove('active')}
  }
  set(action,(!drive&&g.distance()<=4.05)?key('F')+' Enter car':drive&&Math.abs(g.car.speed)<1.8?key('F')+' Exit car':'')
  if(drive&&api.extras){
   const rpmPct=Math.round(clamp((g.car.rpm-900)/(7600-900),0,1)*100)
   const rpmCls=g.car.rpm>6800?'red':g.car.rpm>5600?'warn':''
   const st=api.extras.stats
   const speedKmh=Math.round(Math.abs(g.car.speed)*3.6)
   const modeName=api.extras.driveModeName
   if(speedlines){
    const warp=clamp((speedKmh-180)/260,0,1)+g.car.nitroActive*0.35
    speedlines.style.opacity=Math.min(1,warp).toFixed(2)
   }
   const dmg=api.damage
   const hpHtml=dmg&&dmg.damaged?'<span class="hp'+(dmg.health<40?' crit':dmg.health<75?' warn':'')+'"><i style="width:'+dmg.health+'%"></i></span><small class="hplabel">L'+dmg.level+' · BODY '+dmg.health+'%'+(dmg.detachedCount?' · '+dmg.detachedCount+' LOST':'')+' &nbsp;·&nbsp; V REPAIR</small>':''
   set(read,'<b>'+speedKmh+'</b> km/h &nbsp; '+(g.car.speed<-.15?'R':Math.abs(g.car.speed)<.2?'P':'D'+g.car.gear)+' <em class="dmode m'+api.extras.driveMode+'">'+modeName+'</em>'+
    '<span class="rpm '+rpmCls+'"><i style="width:'+rpmPct+'%"></i></span>'+
    '<span class="charge'+(g.car.boosting?' active':'')+'"><i style="width:'+Math.round(g.car.nitro*100)+'%"></i></span><small>'+(document.documentElement.classList.contains('touch-play')?'':'SHIFT &nbsp; ')+'NITRO &nbsp; '+Math.round(g.car.nitro*100)+'%</small>'+
    hpHtml+
    '<small class="telemetry">TOP '+Math.round(st.topSpeed)+' &nbsp;·&nbsp; TRIP '+api.extras.tripKm.toFixed(1)+' km</small>')
   const dl=api.extras.driftLive
   if(dl){
    set(driftBox,'<em>DRIFT</em> <b>+'+dl.score.toLocaleString()+'</b>'+(dl.combo>1?' <span class="combo">x'+dl.combo+'</span>':''))
    driftBox.classList.add('live')
   }else if(api.extras.driftToast){
    set(driftBox,'<b>'+api.extras.driftToast+'</b>')
    driftBox.classList.add('live')
   }else{
    set(driftBox,'')
    driftBox.classList.remove('live')
   }
   const tr=api.extras.trial
   if(tr){
    set(trialBox,'<span>GATE '+(tr.index+1)+'/'+tr.total+'</span><b>'+formatTime(tr.time)+'</b><small>'+tr.name+' · '+tr.dist+' m</small>')
   }else set(trialBox,'')
  }else{
   set(read,drive?'<b>'+Math.round(Math.abs(g.car.speed)*3.6)+'</b> km/h &nbsp; '+(g.car.speed<-.15?'R':Math.abs(g.car.speed)<.2?'P':'D'+g.car.gear)+
    '<span class="charge'+(g.car.boosting?' active':'')+'"><i style="width:'+Math.round(g.car.nitro*100)+'%"></i></span><small>'+(document.documentElement.classList.contains('touch-play')?'':'SHIFT &nbsp; ')+'NITRO &nbsp; '+Math.round(g.car.nitro*100)+'%</small>':'')
   if(speedlines)speedlines.style.opacity='0'
   set(driftBox,'');driftBox.classList.remove('live')
   set(trialBox,'')
  }
  set(get('hint'),drive?key('WASD')+' Drive '+key('Shift')+' Nitro '+key('G')+' Mode '+key('U')+' Neon '+key('K')+' Photo '+key('T')+' Trial '+key('E')+' Horn '+key('Q')+' Weather '+key('R')+' Reset '+key('Esc')+' Menu':key('WASD')+' Move '+key('Shift')+' Sprint '+key('T')+' Trial '+key('M')+' Map '+key('Esc')+' Menu')
  get('hint').style.opacity=(now<11||drive&&Math.abs(g.car.speed)<4)?1:0
 }
 const moveKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space','ShiftLeft','ShiftRight'])
 const keyMap={w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD',e:'KeyE',g:'KeyG',u:'KeyU',v:'KeyV',k:'KeyK',q:'KeyQ',t:'KeyT',f:'KeyF',c:'KeyC',l:'KeyL',r:'KeyR',m:'KeyM',p:'KeyP',h:'KeyH'}
 const mapKey=e=>{
  if(e.code&&moveKeys.has(e.code))return e.code
  return keyMap[e.key?.toLowerCase()]||e.code
 }
 app.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b)command(b.dataset.act)})
 window.addEventListener('pointerdown',()=>{if(mode==='play'&&!api.qa)audio.unlock?.()},{passive:true})
 window.addEventListener('keydown',e=>{
   if(mode==='play'&&!api.qa)audio.unlock?.()
   if(e.altKey||e.ctrlKey||e.metaKey)return
   const k=mapKey(e)
   if(e.repeat&&!moveKeys.has(k))return
   if(k==='Escape'){if(mode==='play')pause();else if(page!=='root')command('back');else if(mode==='pause'&&performance.now()-releasedAt>195)resume();return}
   if(mode!=='play'){
     if(k==='Enter'&&page==='root'&&e.target.tagName!=='BUTTON'&&e.target.tagName!=='A')command(mode==='intro'?'d1':'play')
     else if(k==='KeyM'&&page==='map')mode==='pause'?resume():open()
     return
   }
   if(k==='KeyM'){pause('map');return}
   if(k==='KeyH'){hide=!hide;info.hidden=hide;note.classList.remove('up');return}
   if(k==='KeyP'){pause('climate');return}
   if(k==='KeyT'){api.extras?.toggleTrial();return}
   if(k==='KeyG'&&g.driving){api.extras?.cycleDriveMode();return}
   if(k==='KeyU'&&g.driving){api.extras?.cycleNeon();return}
   if(k==='KeyV'&&g.driving&&api.damage?.damaged){api.damage.repair();api.destructibles?.resetAll();api.police?.clearWanted();api.extras?.sfx.reset();notice('BMW M8 REPAIRED · 100% BODY');return}
   if(k==='KeyK'){api.extras?.takePhoto(api.renderer);return}
   if(k==='KeyQ'){s.weather=(s.weather+1)%skies.length;save();api.refresh();api.extras?.sfx.weather();notice('WEATHER · '+skies[s.weather].name);return}
   if(k==='KeyE'&&g.driving){api.extras?.sfx.setHorn(true);return}
   if(k==='KeyR'&&g.driving){api.extras?.resetCarToRoad();return}
   if(moveKeys.has(k)||k==='Enter')e.preventDefault()
   if(k==='KeyF'||k==='KeyC')mouse.reset()
   g.key(k,true)
 })
 window.addEventListener('keyup',e=>{const k=mapKey(e);if(k==='KeyE')api.extras?.sfx.setHorn(false);g.key(k,false)})
 window.addEventListener('blur',()=>{api.extras?.sfx.setHorn(false);if(mode==='play'&&!api.qa)pause()})
 window.addEventListener('wheel',e=>{if(mode==='play'){e.preventDefault();g.wheel(e.deltaY)}},{passive:false})
 open()
 return {get mode(){return mode},set mode(m){mode=m;menu.hidden=m!=='intro'},get dirty(){return dirty},sync,command,notice,pause,stepLook:mouse.stepLook}
}
