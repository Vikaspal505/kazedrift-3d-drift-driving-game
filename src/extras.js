import * as T from 'three'
import {PI,sin,cos,abs,hypot,clamp,bend,outer,depots,roadInfo} from './atlas.js'

const STATS_KEY='kazedrift_stats_v1'
const DEFAULT_STATS={topSpeed:0,totalKm:0,bestDrift:0,bestTrial:0,bestTrap:0}
export const DRIVE_MODES=['SPORT','RACE','DRIFT']
const NEON_COLORS=[
  {name:'OFF',hex:0x000000},
  {name:'MINT',hex:0x6bffd2},
  {name:'CYAN',hex:0x2ad4ff},
  {name:'VIOLET',hex:0xb25cff},
  {name:'CRIMSON',hex:0xff3355},
  {name:'GOLD',hex:0xffcc33}
]
const SPEED_TRAPS=[
  {name:'Kasumi Straight',x:bend(620),z:620},
  {name:'Cedar Run',x:bend(240),z:240},
  {name:'North Highway',x:bend(-140),z:-140},
  {name:'Asahi Pass',x:outer(260,1),z:260}
]

function loadStats(){
  try{
    const raw=JSON.parse(localStorage.getItem(STATS_KEY))
    if(!raw)return {...DEFAULT_STATS}
    return {
      topSpeed:Number.isFinite(raw.topSpeed)?raw.topSpeed:0,
      totalKm:Number.isFinite(raw.totalKm)?raw.totalKm:0,
      bestDrift:Number.isFinite(raw.bestDrift)?raw.bestDrift:0,
      bestTrial:Number.isFinite(raw.bestTrial)?raw.bestTrial:0,
      bestTrap:Number.isFinite(raw.bestTrap)?raw.bestTrap:0
    }
  }catch{return {...DEFAULT_STATS}}
}

function saveStats(stats){
  try{localStorage.setItem(STATS_KEY,JSON.stringify(stats))}catch{}
}

// Lightweight Web Audio synthesizer for horn, drift chime, checkpoint ping & finish fanfare
function createSfx(settings){
  let ctx=null
  let hornGain=null
  let hornOsc=[]
  function ensure(){
    if(!ctx){
      const AC=window.AudioContext||window.webkitAudioContext
      if(!AC)return null
      ctx=new AC()
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{})
    return ctx
  }
  function vol(scale=1){return clamp((settings.volume??.63)*scale,0,1)}
  function tone(freq,dur,type='sine',gain=0.14,delay=0,endFreq=null){
    const c=ensure();if(!c)return
    const t=c.currentTime+delay
    const o=c.createOscillator(),g=c.createGain()
    o.type=type
    o.frequency.setValueAtTime(freq,t)
    if(endFreq)o.frequency.exponentialRampToValueAtTime(endFreq,t+dur)
    g.gain.setValueAtTime(0.0001,t)
    g.gain.linearRampToValueAtTime(vol(gain),t+0.015)
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur)
    o.connect(g).connect(c.destination)
    o.start(t);o.stop(t+dur+0.02)
  }
  function setHorn(on){
    if(on){
      if(hornGain)return
      const c=ensure();if(!c)return
      const g=c.createGain()
      const f=c.createBiquadFilter()
      f.type='lowpass';f.frequency.value=1650
      g.gain.setValueAtTime(0.0001,c.currentTime)
      g.gain.linearRampToValueAtTime(vol(0.11),c.currentTime+0.03)
      g.connect(f).connect(c.destination)
      // Classic BMW dual-tone horn (F4 + A4ish slightly detuned)
      hornOsc=[349.23,440].map(freq=>{
        const o=c.createOscillator()
        o.type='sawtooth'
        o.frequency.value=freq
        o.connect(g)
        o.start()
        return o
      })
      hornGain=g
    }else if(hornGain&&ctx){
      const g=hornGain,os=hornOsc
      hornGain=null;hornOsc=[]
      const t=ctx.currentTime
      g.gain.cancelScheduledValues(t)
      g.gain.setValueAtTime(Math.max(0.0001,g.gain.value),t)
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.07)
      setTimeout(()=>os.forEach(o=>{try{o.stop();o.disconnect()}catch{}}),100)
    }
  }
  return {
    setHorn,
    checkpoint(){
      tone(587.33,0.12,'triangle',0.15,0)
      tone(880,0.22,'triangle',0.16,0.08)
    },
    finish(){
      tone(523.25,0.16,'triangle',0.16,0)
      tone(659.25,0.16,'triangle',0.16,0.1)
      tone(783.99,0.18,'triangle',0.16,0.2)
      tone(1046.5,0.42,'triangle',0.2,0.3)
    },
    driftBank(){
      tone(440,0.1,'sine',0.09,0,660)
    },
    weather(){
      tone(320,0.11,'sine',0.07,0,480)
    },
    reset(){
      tone(280,0.12,'triangle',0.1,0,180)
    },
    modeSwitch(idx){
      tone(idx===1?520:idx===2?340:420,0.11,'triangle',0.11,0,idx===1?780:idx===2?260:520)
    },
    neon(){
      tone(660,0.09,'sine',0.08,0,990)
    },
    shutter(){
      tone(1200,0.04,'square',0.07,0,320)
      tone(820,0.06,'triangle',0.08,0.04,240)
    },
    trap(){
      tone(740,0.1,'triangle',0.14,0)
      tone(1110,0.18,'triangle',0.15,0.07)
    },
    nitroOn(){
      tone(180,0.28,'sawtooth',0.09,0,540)
      tone(360,0.22,'triangle',0.08,0.02,880)
    },
    nitroOff(){
      tone(620,0.18,'sine',0.07,0,180)
    }
  }
}

function makeNeonTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d')
  const gr=g.createRadialGradient(64,64,6,64,64,62)
  gr.addColorStop(0,'rgba(255,255,255,0.95)')
  gr.addColorStop(0.45,'rgba(255,255,255,0.52)')
  gr.addColorStop(0.78,'rgba(255,255,255,0.12)')
  gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr
  g.fillRect(0,0,128,128)
  const tex=new T.CanvasTexture(c)
  return tex
}

function makeUnderglow(scene){
  const tex=makeNeonTexture()
  const geo=new T.PlaneGeometry(3.9,6.6)
  geo.rotateX(-PI/2)
  const mat=new T.MeshBasicMaterial({
    map:tex,color:0x6bffd2,transparent:true,opacity:0.78,
    blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3
  })
  const mesh=new T.Mesh(geo,mat)
  mesh.name='NeonUnderglow'
  mesh.visible=false
  scene.add(mesh)
  return mesh
}

// Scenic checkpoint sprint route along Kasumi Valley -> North Highway -> Kitano -> Shinmachi
export const TRIAL_ROUTE=[
  {name:'Kasumi Curve',x:bend(660),z:660},
  {name:'Valley Straight',x:bend(420),z:420},
  {name:'Cedar Grove',x:bend(180),z:180},
  {name:'North Highway',x:bend(-80),z:-80},
  {name:'East Line Gate',x:0,z:-336},
  {name:'Mid Kitano',x:0,z:-592},
  {name:'Central Kitano',x:0,z:-840},
  {name:'Shinmachi Turn',x:-120,z:-976},
  {name:'Shinmachi West',x:-280,z:-976},
  {name:'Finish Line',x:-420,z:-976}
]

function makeGateMesh(scene){
  const group=new T.Group()
  group.name='CheckpointGate'
  group.visible=false
  const ringGeo=new T.TorusGeometry(6.4,0.24,14,48)
  const ringMat=new T.MeshBasicMaterial({color:0xbcf5dc,transparent:true,opacity:0.88})
  const ring=new T.Mesh(ringGeo,ringMat)
  ring.position.y=3.4
  group.add(ring)

  const innerGeo=new T.TorusGeometry(5.6,0.09,10,48)
  const innerMat=new T.MeshBasicMaterial({color:0x6bd7ff,transparent:true,opacity:0.7})
  const inner=new T.Mesh(innerGeo,innerMat)
  inner.position.y=3.4
  group.add(inner)

  const beamGeo=new T.CylinderGeometry(0.18,0.65,75,12,1,true)
  const beamMat=new T.MeshBasicMaterial({color:0xbcf5dc,transparent:true,opacity:0.18,side:T.DoubleSide,depthWrite:false})
  const beam=new T.Mesh(beamGeo,beamMat)
  beam.position.y=37.5
  group.add(beam)

  const baseGeo=new T.RingGeometry(5.6,7.2,40)
  const baseMat=new T.MeshBasicMaterial({color:0xbcf5dc,transparent:true,opacity:0.42,side:T.DoubleSide,depthWrite:false})
  const base=new T.Mesh(baseGeo,baseMat)
  base.rotation.x=-PI/2
  base.position.y=0.14
  group.add(base)

  scene.add(group)
  return {group,ring,inner,beam,base}
}

export function formatTime(sec){
  const s=Math.max(0,sec)
  const m=Math.floor(s/60)
  const r=s-m*60
  return m+':'+(r<10?'0':'')+r.toFixed(2)
}

export function createExtras({scene,world,game,settings,notice}){
  const sfx=createSfx(settings)
  const stats=loadStats()
  const gate=makeGateMesh(scene)
  const underglow=makeUnderglow(scene)
  let neonIndex=0
  let driveMode=0
  let wasBoosting=false
  const trapCooldown=new Float64Array(SPEED_TRAPS.length)
  game.car.driveMode=driveMode

  let tripKm=0
  let lastX=game.car.x,lastZ=game.car.z
  let driftScore=0,driftCombo=1,driftIdle=0,driftActive=false,driftToast=null,driftToastHold=0
  let trial={active:false,index:0,time:0,lastSplit:0,flash:0}
  let statDirty=false,saveTimer=0

  // Minimap state
  let mapCanvas=null,mapCtx=null
  let lastMapDraw=0

  function bindMinimap(canvas){
    mapCanvas=canvas
    mapCtx=canvas?canvas.getContext('2d'):null
  }

  function startTrial(){
    if(!game.driving){
      game.jump(1) // Start at Kasumi Valley facing the highway
    }else{
      // Move near the start of Kasumi Valley so the run is fair and immediate
      game.jump(1)
    }
    trial={active:true,index:0,time:0,lastSplit:0,flash:0}
    game.car.nitro=1
    updateGatePose()
    sfx.checkpoint()
    notice('TIME TRIAL STARTED · Gate 1/'+TRIAL_ROUTE.length)
  }

  function stopTrial(silent=false){
    trial.active=false
    gate.group.visible=false
    if(!silent)notice('Time Trial cancelled')
  }

  function toggleTrial(){
    if(trial.active)stopTrial(false)
    else startTrial()
  }

  function cycleDriveMode(){
    driveMode=(driveMode+1)%DRIVE_MODES.length
    game.car.driveMode=driveMode
    sfx.modeSwitch(driveMode)
    const desc=driveMode===1?'MAX SPEED · SHARPER GRIP':driveMode===2?'LOOSE TAIL · +25% DRIFT':'BALANCED GRIP & SPEED'
    notice('MODE · '+DRIVE_MODES[driveMode]+'  —  '+desc)
    return driveMode
  }

  function cycleNeon(){
    neonIndex=(neonIndex+1)%NEON_COLORS.length
    const n=NEON_COLORS[neonIndex]
    underglow.visible=neonIndex!==0
    if(neonIndex!==0)underglow.material.color.setHex(n.hex)
    sfx.neon()
    notice('UNDERGLOW · '+n.name)
    return neonIndex
  }

  function takePhoto(renderer){
    if(!renderer||!renderer.domElement)return
    sfx.shutter()
    const flash=document.getElementById('flash')
    if(flash){
      flash.classList.remove('pop')
      void flash.offsetWidth
      flash.classList.add('pop')
    }
    try{
      const url=renderer.domElement.toDataURL('image/png')
      const a=document.createElement('a')
      a.href=url
      a.download='kazedrift-'+Date.now()+'.png'
      a.click()
      notice('SNAPSHOT SAVED')
    }catch{
      notice('Snapshot unavailable')
    }
  }

  function updateGatePose(){
    if(!trial.active){gate.group.visible=false;return}
    const cur=TRIAL_ROUTE[trial.index]
    const next=TRIAL_ROUTE[trial.index+1]
    const y=world.floor(cur.x,cur.z)
    gate.group.visible=true
    gate.group.position.set(cur.x,y,cur.z)
    if(next){
      gate.group.rotation.y=Math.atan2(next.x-cur.x,next.z-cur.z)
    }else{
      gate.group.rotation.y=PI/2
    }
    const isFinish=trial.index===TRIAL_ROUTE.length-1
    gate.ring.material.color.setHex(isFinish?0xffdf7a:0xbcf5dc)
    gate.beam.material.color.setHex(isFinish?0xffdf7a:0xbcf5dc)
    gate.base.material.color.setHex(isFinish?0xffdf7a:0xbcf5dc)
  }

  function resetCarToRoad(){
    const c=game.car
    if(!game.driving)return false
    // Find nearest point on a drivable road within a small radius
    let best=null,bestDist=Infinity
    const step=2
    for(let dz=-24;dz<=24;dz+=step){
      for(let dx=-24;dx<=24;dx+=step){
        const x=c.x+dx,z=c.z+dz
        if(roadInfo(x,z)<-0.4){
          const d=dx*dx+dz*dz
          if(d<bestDist){bestDist=d;best={x,z}}
        }
      }
    }
    if(best){
      c.x=best.x;c.z=best.z
    }
    c.speed=0;c.steer=0;c.slip=0;c.yawRate=0;c.gas=0;c.drifting=false;c.boosting=false;c.nitroActive=0
    sfx.reset()
    notice('BMW reset onto road')
    return true
  }

  function drawMinimap(time){
    if(!mapCtx||!mapCanvas)return
    if(time-lastMapDraw<0.045)return // ~22 Hz crisp & cheap
    lastMapDraw=time

    const ctx=mapCtx,W=mapCanvas.width,H=mapCanvas.height
    const R=W/2
    const cx=R,cy=R
    const scale=0.46 // px per metre (~340m radius view)
    const who=game.driving?game.car:game.walk
    const heading=game.driving?game.car.yaw:game.walk.yaw

    ctx.clearRect(0,0,W,H)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx,cy,R-2,0,PI*2)
    ctx.clip()

    // Background radar fill
    const bg=ctx.createRadialGradient(cx,cy,4,cx,cy,R)
    bg.addColorStop(0,'rgba(12,30,34,0.92)')
    bg.addColorStop(1,'rgba(7,16,20,0.95)')
    ctx.fillStyle=bg
    ctx.fillRect(0,0,W,H)

    // Subtle range rings
    ctx.strokeStyle='rgba(188,245,220,0.09)'
    ctx.lineWidth=1
    for(const rr of [R*0.36,R*0.7]){
      ctx.beginPath();ctx.arc(cx,cy,rr,0,PI*2);ctx.stroke()
    }

    // Rotate map so forward (-Z rotated by yaw) points UP on screen
    ctx.save()
    ctx.translate(cx,cy)
    ctx.rotate(heading)
    ctx.scale(scale,scale)
    ctx.translate(-who.x,-who.z)

    // Draw nearby road segments
    const reach=(R/scale)+40
    for(const road of world.roads){
      const pts=road.pts
      if(!pts.length)continue
      ctx.beginPath()
      let started=false
      for(let i=0;i<pts.length;i++){
        const [x,z]=pts[i]
        if(abs(x-who.x)>reach&&abs(z-who.z)>reach){started=false;continue}
        if(!started){ctx.moveTo(x,z);started=true}else ctx.lineTo(x,z)
      }
      ctx.strokeStyle=road.kind==='main'?'rgba(188,245,220,0.72)':'rgba(155,182,185,0.48)'
      ctx.lineWidth=road.kind==='main'?13:road.kind==='street'||road.kind==='avenue'?10:8
      ctx.lineCap='round'
      ctx.lineJoin='round'
      ctx.stroke()
    }

    // Depot pins
    ctx.fillStyle='rgba(255,255,255,0.55)'
    for(const [,dx,dz] of depots){
      if(hypot(dx-who.x,dz-who.z)>reach)continue
      ctx.beginPath()
      ctx.arc(dx,dz,10,0,PI*2)
      ctx.fill()
    }

    // Active checkpoint beacon on radar
    if(trial.active){
      const cur=TRIAL_ROUTE[trial.index]
      const pulse=14+Math.sin(time*8)*5
      ctx.strokeStyle=trial.index===TRIAL_ROUTE.length-1?'#ffdf7a':'#6bd7ff'
      ctx.lineWidth=5
      ctx.beginPath()
      ctx.arc(cur.x,cur.z,pulse,0,PI*2)
      ctx.stroke()
      ctx.fillStyle=ctx.strokeStyle
      ctx.beginPath()
      ctx.arc(cur.x,cur.z,7,0,PI*2)
      ctx.fill()
    }

    ctx.restore()

    // Edge directional arrow when active checkpoint is outside radar range
    if(trial.active){
      const cur=TRIAL_ROUTE[trial.index]
      const dx=cur.x-who.x,dz=cur.z-who.z
      const dist=hypot(dx,dz)
      if(dist*scale>R-18){
        const ang=Math.atan2(dz,dx)+heading
        const ax=cx+Math.cos(ang)*(R-14),ay=cy+Math.sin(ang)*(R-14)
        ctx.save()
        ctx.translate(ax,ay)
        ctx.rotate(ang)
        ctx.fillStyle=trial.index===TRIAL_ROUTE.length-1?'#ffdf7a':'#6bd7ff'
        ctx.beginPath()
        ctx.moveTo(8,0);ctx.lineTo(-5,-5);ctx.lineTo(-5,5);ctx.closePath()
        ctx.fill()
        ctx.restore()
      }
    }

    // North indicator orbiting the rim
    const nAng=-PI/2+heading
    const nx=cx+Math.cos(nAng)*(R-11),ny=cy+Math.sin(nAng)*(R-11)
    ctx.font='700 10px Barlow, Segoe UI, sans-serif'
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle='#bcf5dc'
    ctx.fillText('N',nx,ny)

    // Player car directional chevron in center
    ctx.fillStyle='#fdf6d9'
    ctx.strokeStyle='#071217'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.moveTo(cx,cy-9)
    ctx.lineTo(cx+6,cy+6)
    ctx.lineTo(cx,cy+3)
    ctx.lineTo(cx-6,cy+6)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()

    ctx.restore()

    // Crisp outer rim
    ctx.strokeStyle='rgba(188,245,220,0.42)'
    ctx.lineWidth=2
    ctx.beginPath()
    ctx.arc(cx,cy,R-1,0,PI*2)
    ctx.stroke()
  }

  function update(dt,time,playing){
    if(dt<=0)return
    const c=game.car

    // Trip & Total Distance + Top Speed
    if(playing&&game.driving){
      const moved=hypot(c.x-lastX,c.z-lastZ)
      if(moved>0&&moved<40){
        const km=moved/1000
        tripKm+=km
        stats.totalKm+=km
        statDirty=true
      }
      const kmh=abs(c.speed)*3.6
      if(kmh>stats.topSpeed){
        stats.topSpeed=kmh
        statDirty=true
      }
    }
    lastX=c.x;lastZ=c.z

    // Drift scoring & combo system
    if(playing&&game.driving){
      const speedKmh=abs(c.speed)*3.6
      const slipDeg=abs(c.slip)*180/PI
      const sliding=(c.drifting||slipDeg>14)&&speedKmh>28
      if(sliding){
        driftActive=true
        driftIdle=0
        const modeMult=driveMode===2?1.25:1
        const gain=(speedKmh*0.5+slipDeg*4.5)*dt*driftCombo*modeMult
        driftScore+=gain
        if(driftScore>1500&&driftCombo<5)driftCombo=Math.min(5,1+Math.floor(driftScore/1500))
      }else if(driftActive){
        driftIdle+=dt
        if(driftIdle>1.15){
          const banked=Math.round(driftScore)
          if(banked>=150){
            let msg='DRIFT  +'+banked.toLocaleString()+(driftCombo>1?'  (x'+driftCombo+')':'')
            if(banked>stats.bestDrift){
              stats.bestDrift=banked
              statDirty=true
              msg+='  · NEW BEST!'
            }
            driftToast=msg
            driftToastHold=2.4
            sfx.driftBank()
          }
          driftScore=0;driftCombo=1;driftActive=false;driftIdle=0
        }
      }
    }else if(driftActive){
      driftScore=0;driftCombo=1;driftActive=false;driftIdle=0
    }
    if(driftToastHold>0){
      driftToastHold-=dt
      if(driftToastHold<=0)driftToast=null
    }

    // Time Trial update
    if(trial.active){
      if(playing)trial.time+=dt
      const cur=TRIAL_ROUTE[trial.index]
      gate.ring.rotation.z=time*0.7
      gate.inner.rotation.z=-time*1.3
      const pulse=1+Math.sin(time*5.2)*0.045
      gate.ring.scale.setScalar(pulse)
      const dist=hypot(c.x-cur.x,c.z-cur.z)
      if(playing&&game.driving&&dist<12){
        if(trial.index<TRIAL_ROUTE.length-1){
          trial.index++
          trial.lastSplit=trial.time
          c.nitro=Math.min(1,c.nitro+0.35)
          updateGatePose()
          sfx.checkpoint()
          notice('CHECKPOINT '+trial.index+'/'+TRIAL_ROUTE.length+' · '+formatTime(trial.time)+' · +35% Nitro')
        }else{
          const finalTime=trial.time
          trial.active=false
          gate.group.visible=false
          sfx.finish()
          let msg='FINISH · '+formatTime(finalTime)
          if(!stats.bestTrial||finalTime<stats.bestTrial){
            stats.bestTrial=finalTime
            statDirty=true
            msg+=' · NEW RECORD!'
          }
          notice(msg)
        }
      }
    }

    // Neon underglow follows the BMW chassis
    if(underglow.visible){
      underglow.position.set(c.x,world.floor(c.x,c.z)+0.09,c.z)
      underglow.rotation.y=c.yaw
      const pulse=0.68+Math.sin(time*4.5)*0.12+(c.nitroActive>0.05?0.22:0)
      underglow.material.opacity=Math.min(1,pulse)
    }

    // Edge-triggered nitro activation/deactivation sound effects (never spammed per frame)
    if(playing&&game.driving){
      const isB=!!c.boosting
      if(isB&&!wasBoosting)sfx.nitroOn()
      else if(!isB&&wasBoosting)sfx.nitroOff()
      wasBoosting=isB
    }else if(wasBoosting){
      wasBoosting=false
    }

    // Highway Speed Traps
    if(playing&&game.driving){
      const kmh=abs(c.speed)*3.6
      for(let i=0;i<SPEED_TRAPS.length;i++){
        if(trapCooldown[i]>0){trapCooldown[i]-=dt;continue}
        const tr=SPEED_TRAPS[i]
        if(kmh>=160&&hypot(c.x-tr.x,c.z-tr.z)<16){
          trapCooldown[i]=18
          c.nitro=Math.min(1,c.nitro+0.25)
          sfx.trap()
          const rounded=Math.round(kmh)
          let msg='SPEED TRAP · '+tr.name.toUpperCase()+' · '+rounded+' km/h'
          if(rounded>stats.bestTrap){
            stats.bestTrap=rounded;statDirty=true
            msg+=' · NEW RECORD!'
          }
          notice(msg)
        }
      }
    }

    // Periodic persistence
    saveTimer+=dt
    if(statDirty&&saveTimer>4){
      saveStats(stats);statDirty=false;saveTimer=0
    }

    if(playing)drawMinimap(time)
  }

  return {
    sfx,
    stats,
    bindMinimap,
    update,
    startTrial,
    stopTrial,
    toggleTrial,
    cycleDriveMode,
    cycleNeon,
    takePhoto,
    resetCarToRoad,
    get driveMode(){return driveMode},
    get driveModeName(){return DRIVE_MODES[driveMode]},
    get neonName(){return NEON_COLORS[neonIndex].name},
    get tripKm(){return tripKm},
    get driftLive(){return driftActive&&driftScore>=40?{score:Math.round(driftScore),combo:driftCombo}:null},
    get driftToast(){return driftToast},
    get trial(){
      if(!trial.active)return null
      const cur=TRIAL_ROUTE[trial.index]
      return {
        index:trial.index,
        total:TRIAL_ROUTE.length,
        name:cur.name,
        time:trial.time,
        dist:Math.round(hypot(game.car.x-cur.x,game.car.z-cur.z))
      }
    }
  }
}
