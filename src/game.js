import * as T from 'three'
import {installTouch} from './touch.js'
const mobile=matchMedia('(pointer:coarse), (hover:none) and (any-pointer:coarse)').matches
import {makeWorld,clamp} from './atlas.js'
import {createArchitecture} from './architecture.js'
import {createGround} from './ground.js'
import {roadsides} from './streets.js'
import {climate,makeProbe,skies} from './climate.js'
import {createBMW} from './bmw.js'
import {createTraffic} from './traffic.js'
import {createFlora} from './flora.js'
import {Soundscape} from './sound.js'
import {controller} from './control.js'
import {makeExhaust} from './exhaust.js'
import {makeBrakes} from './brakes.js'
import {makeWake} from './wake.js'
import {primeMap} from './prime.js'
import {finish} from './finish.js'
import {hud} from './ui.js'
import {createExtras} from './extras.js'
import {createDamageSystem} from './damage.js'
import {createWorldFX} from './world_fx.js'
import {createDestructibles} from './destructibles.js'
import {createPoliceSystem} from './police.js'
import {createWindSystem} from './smoke_fx.js'
import {createGamepadAdapter} from './gamepad.js'

export async function start(qa){
 const autoQuality=mobile?((navigator.hardwareConcurrency||4)<=4||(navigator.deviceMemory&&navigator.deviceMemory<=4)?0:1):2
 const settings={weather:0,quality:autoQuality,blur:1,volume:.63,ev:1,sensitivity:1,showFps:true,policeEnabled:true}
 if(!qa){try{const v=JSON.parse(localStorage.getItem('meridian1'));for(let k in settings)if(v&&typeof v[k]===typeof settings[k])settings[k]=v[k]}catch{}}
 for(const [key,lo,hi] of [['blur',0,1],['ev',.6,1.65],['volume',0,1],['sensitivity',.15,1.9],['quality',0,2],['weather',0,skies.length-1]]){
    const n=clamp(settings[key],lo,hi)
    settings[key]=(key==='quality'||key==='weather')?Math.round(n):n
 }
 const canvas=document.getElementById('world')
 const renderer=new T.WebGLRenderer({canvas,alpha:false,antialias:!mobile,powerPreference:'high-performance',preserveDrawingBuffer:!!qa})
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.155,6200)
 const stage=(t)=>{document.getElementById('stage').textContent=t}
 const audio=new Soundscape(),compose=finish(renderer)
 const resize=()=>{
   const ratio=Math.min(window.devicePixelRatio,(mobile?[.65,.82,1.05]:[.78,1,1.38])[settings.quality],Math.sqrt((mobile?[.30e6,.56e6,1.05e6]:[1.1e6,2.08e6,3.69e6])[settings.quality]/(innerWidth*innerHeight)))
   renderer.setPixelRatio(ratio)
   renderer.setSize(innerWidth,innerHeight,false)
   camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
 }
 resize();window.addEventListener('resize',resize)
 window.addEventListener('orientationchange',()=>setTimeout(resize,120))
 window.visualViewport?.addEventListener('resize',resize)
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();ui?.notice?.('Graphics context paused — restoring…')})
 canvas.addEventListener('webglcontextrestored',()=>{full=true;resize();ui?.notice?.('Graphics restored')})
 stage('Building the valley')
 const world=makeWorld(),street=roadsides(scene,world)
 const [ground,arch,sky,car,flora,traffic]=await Promise.all([createGround(scene,world),createArchitecture(scene,world),climate(scene,renderer),createBMW(scene),createFlora(scene,world),createTraffic(scene,world)])
 const wake=makeWake(scene),exhaust=makeExhaust(scene,car,audio),brakes=makeBrakes(scene,car,world)
 const probe=makeProbe(renderer,scene,car,arch,ground)
 stage('Setting up lighting')
 const wind=createWindSystem()
 let ui,extras,damage,worldFx,destructibles,police,weather=-1,t=0,full=true,frame=0,last=performance.now(),mark=last,ticks=0,fps=0
 const game=controller({world,bmw:car,traffic,camera,audio,settings,notice:s=>ui.notice(s),onImpact:(wx,wy,wz,sp,dx,dz,c,now)=>{
   const pwr=damage?.hit(wx,wy,wz,sp,dx,dz,c,now)
   if(sp>10)police?.reportIncident(sp>22?2:1,now)
   return pwr
 },getPenalty:()=>damage?.getHandlingPenalty()})
 damage=createDamageSystem(scene,car,world,settings,s=>ui.notice(s))
 worldFx=createWorldFX(scene,world)
 destructibles=createDestructibles(scene,world,(prop,sp,now)=>{
   if(prop.spec.damageFactor>0){
     damage?.hit(prop.x,prop.y+0.5,prop.z,sp*prop.spec.damageFactor,0,-1,game.car,now)
   }
   if(sp>14)police?.reportIncident(1,now)
 })
 police=createPoliceSystem(scene,world,settings,s=>ui.notice(s),(unit,rel,now)=>{
   damage?.hit(unit.x,world.floor(unit.x,unit.z)+0.65,unit.z,rel*0.8,0,-1,game.car,now)
   police?.reportIncident(1,now)
 })
 extras=createExtras({scene,world,game,settings,notice:s=>ui.notice(s)})
 function draw(dt=0,force=false){
   t+=dt;frame++
   const p=skies[settings.weather]
   if(weather!==settings.weather){weather=settings.weather;sky.select(weather);ground.wet.value=p.wet;full=true}
   if(ui.mode==='play'){ui.stepLook(dt);game.tick(dt,t)}
   game.pose(dt,t,p,ui.mode==='intro')
   wind.update(dt,p.wind)
   damage.update(dt,game.car,t,wind)
   worldFx.update(dt,t,game.car,game.inside,p,camera.position)
   destructibles.update(dt,game.car,t)
   police.update(dt,t,game.car,ui.mode==='play')
   extras.update(dt,t,ui.mode==='play')
   wake.update(dt,game.car,world,p)
   exhaust.update(dt,game.car,p)
   brakes.update(dt,game.car,p)
   const pos=camera.position
   traffic.update(dt,game.position,game.car,p.night)
   arch.update(pos,p.night);street.update(pos,p.night)
   flora.update(dt,t,pos,p.wind,game.driving?car.root.position:null)
   ground.windTime.value=t
   sky.update(pos,t,settings.ev,camera)
   const near=game.driving||game.distance()<235
   if(near)probe.sample(force||full,t,settings.quality)
   car.root.visible=near
   const useShadows=!mobile||settings.quality>0
   if(renderer.shadowMap.enabled!==useShadows)renderer.shadowMap.enabled=useShadows
   if(!mobile)ground.reflect(renderer,camera,car,settings.quality)
   renderer.shadowMap.needsUpdate=useShadows&&(force||full||(mobile?frame%5===0:(frame%2===0||settings.quality===2||game.driving)))
   compose(scene,camera,game,mobile&&settings.quality<2?0:settings.quality,sky,t,car,settings.blur)
   full=false
   ui.sync(dt,fps)
 }
 stage('Preparing roadside objects')
 const initial=skies[settings.weather]
 sky.select(settings.weather)
 game.pose(0,0,initial,true)
 arch.update(camera.position,initial.night);street.update(camera.position,initial.night)
 traffic.update(0,game.position,game.car,initial.night)
 flora.update(0,0,camera.position,initial.wind,null)
 sky.update(camera.position,0,settings.ev,camera)
 const primed=primeMap(renderer,scene,camera)
 if(qa)window.chrome.webview.postMessage('log:'+JSON.stringify({primed}))
 const api={qa:!!qa,primed,scene,camera,renderer,game,extras,damage,destructibles,police,settings,world,car,traffic,draw,audio,exhaust,brakes,resize,get time(){return t},refresh(){full=true}}
 ui=hud(api);api.ui=ui;installTouch(api)
 const gamepad=createGamepadAdapter(game,ui)
 document.addEventListener('visibilitychange',()=>{
   if(document.hidden){gamepad.releaseAll();game.keys.clear();if(ui.mode==='play'&&!qa)ui.pause()}
 })
 draw(.016,true)
 if(qa){await (await import('../tools/qa.js')).inspect(api);return}
 let next=0,mode=''
 function render(now){
   const interval=ui.mode==='play'?1000/60:ui.mode==='intro'?1000/24:500
   if(mode!==ui.mode){
     mode=ui.mode
     next=last=mark=now
     ticks=fps=0
   }
   if(!document.hidden&&(now+.65>=next||ui.dirty||full)){
     gamepad.poll(api)
     const dt=clamp((now-last)*.001,0,.09)
     next=now-next>=interval||ui.dirty||full?now+interval:next+interval
     last=now
     if(now-mark>750){
     fps=Math.round(ticks*1000/(now-mark));ticks=0;mark=now
     // Adaptive mobile resolution guard: smoothly step down DPR if struggling below 20 FPS
     if(mobile&&mode==='play'&&fps>0&&fps<20&&frame>60){
       const cur=renderer.getPixelRatio()
       if(cur>0.52){renderer.setPixelRatio(Math.max(0.5,cur-0.08));renderer.setSize(innerWidth,innerHeight,false)}
     }
   }
     ticks++
     draw(mode==='pause'?0:dt)
   }
   requestAnimationFrame(render)
 }
 requestAnimationFrame(render)
}
