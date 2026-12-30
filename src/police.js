import * as T from 'three'
import {PI,sin,cos,abs,max,hypot,clamp,bend,angle} from './atlas.js'

// Synthesized distance-attenuated police siren via Web Audio
function createSirenAudio(settings){
  let ctx=null,osc=null,gain=null
  function ensure(){
    if(!ctx){
      const AC=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!AC)return null
      ctx=new AC()
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{})
    if(!osc&&ctx){
      osc=ctx.createOscillator()
      gain=ctx.createGain()
      const filter=ctx.createBiquadFilter()
      filter.type='bandpass';filter.frequency.value=1050;filter.Q.value=1.2
      osc.type='sawtooth'
      osc.frequency.value=720
      gain.gain.value=0
      osc.connect(filter).connect(gain).connect(ctx.destination)
      osc.start()
    }
    return ctx
  }
  function update(active,nearestDist,time){
    if(!active||nearestDist>220){
      if(gain&&ctx)gain.gain.setTargetAtTime(0,ctx.currentTime,0.08)
      return
    }
    const c=ensure();if(!c||!osc||!gain)return
    const wail=0.5+0.5*sin(time*4.6)
    osc.frequency.setTargetAtTime(640+wail*460,c.currentTime,0.04)
    const distAtt=clamp(1-nearestDist/220,0,1)
    const target=distAtt*distAtt*clamp((settings?.volume??0.63)*0.085,0,0.085)
    gain.gain.setTargetAtTime(target,c.currentTime,0.06)
  }
  function stop(){
    if(gain&&ctx)gain.gain.setTargetAtTime(0,ctx.currentTime,0.06)
  }
  return {update,stop}
}

function buildPoliceCar(){
  const g=new T.Group()
  g.name='PoliceInterceptor'
  const white=new T.MeshStandardMaterial({color:0xf2f5f7,roughness:0.28,metalness:0.35})
  const black=new T.MeshStandardMaterial({color:0x11161c,roughness:0.32,metalness:0.45})
  const glass=new T.MeshStandardMaterial({color:0x17242c,roughness:0.12,metalness:0.6})
  const wheelMat=new T.MeshStandardMaterial({color:0x181a1c,roughness:0.8})

  // Lower body
  const chassis=new T.Mesh(new T.BoxGeometry(1.94,0.62,4.55),black)
  chassis.position.y=0.55
  const doors=new T.Mesh(new T.BoxGeometry(1.97,0.58,1.85),white)
  doors.position.set(0,0.56,-0.05)
  const cabin=new T.Mesh(new T.BoxGeometry(1.62,0.52,2.15),white)
  cabin.position.set(0,1.08,0.12)
  const windshield=new T.Mesh(new T.BoxGeometry(1.56,0.42,2.18),glass)
  windshield.position.set(0,1.06,0.12)

  // Headlights & taillights
  const hlMat=new T.MeshBasicMaterial({color:0xfff6dd})
  const tlMat=new T.MeshBasicMaterial({color:0xff2222})
  const hlL=new T.Mesh(new T.BoxGeometry(0.42,0.16,0.08),hlMat)
  hlL.position.set(-0.62,0.62,-2.28)
  const hlR=hlL.clone();hlR.position.x=0.62
  const tlL=new T.Mesh(new T.BoxGeometry(0.46,0.16,0.08),tlMat)
  tlL.position.set(-0.62,0.64,2.28)
  const tlR=tlL.clone();tlR.position.x=0.62

  // Roof lightbar with alternating flashing red/blue beacons
  const bar=new T.Mesh(new T.BoxGeometry(1.25,0.12,0.32),black)
  bar.position.set(0,1.39,0.05)
  const redMat=new T.MeshBasicMaterial({color:0xff1a1a})
  const blueMat=new T.MeshBasicMaterial({color:0x1a7fff})
  const redLight=new T.Mesh(new T.BoxGeometry(0.48,0.14,0.34),redMat)
  redLight.position.set(-0.34,1.40,0.05)
  const blueLight=new T.Mesh(new T.BoxGeometry(0.48,0.14,0.34),blueMat)
  blueLight.position.set(0.34,1.40,0.05)

  // Wheels
  const wGeo=new T.CylinderGeometry(0.34,0.34,0.26,12)
  wGeo.rotateZ(PI/2)
  for(const [wx,wz] of [[-0.95,-1.42],[0.95,-1.42],[-0.95,1.36],[0.95,1.36]]){
    const w=new T.Mesh(wGeo,wheelMat)
    w.position.set(wx,0.34,wz)
    g.add(w)
  }

  g.add(chassis,doors,cabin,windshield,hlL,hlR,tlL,tlR,bar,redLight,blueLight)
  return {mesh:g,redMat,blueMat}
}

function buildTrafficSignal(scene,world,x,z,yaw){
  const g=new T.Group()
  g.name='TrafficSignal'
  g.position.set(x,world.floor(x,z),z)
  g.rotation.y=yaw
  const poleMat=new T.MeshStandardMaterial({color:0x2e353b,metalness:0.7,roughness:0.45})
  const pole=new T.Mesh(new T.CylinderGeometry(0.11,0.14,6.1,8),poleMat)
  pole.position.y=3.05
  const arm=new T.Mesh(new T.BoxGeometry(5.6,0.16,0.16),poleMat)
  arm.position.set(-2.7,5.8,0)
  const box=new T.Mesh(new T.BoxGeometry(0.42,1.15,0.32),new T.MeshStandardMaterial({color:0x171a1c,roughness:0.5}))
  box.position.set(-4.6,5.35,0)

  const rMat=new T.MeshBasicMaterial({color:0x330808})
  const yMat=new T.MeshBasicMaterial({color:0x332608})
  const gMat=new T.MeshBasicMaterial({color:0x11ff66})
  const lGeo=new T.CircleGeometry(0.12,10)
  const lR=new T.Mesh(lGeo,rMat);lR.position.set(-4.6,5.68,0.17)
  const lY=new T.Mesh(lGeo,yMat);lY.position.set(-4.6,5.35,0.17)
  const lG=new T.Mesh(lGeo,gMat);lG.position.set(-4.6,5.02,0.17)
  g.add(pole,arm,box,lR,lY,lG)
  scene.add(g)
  return {rMat,yMat,gMat}
}

export function createPoliceSystem(scene,world,settings,notice,onPoliceHit){
  const siren=createSirenAudio(settings)
  const units=[]
  let wanted=0 // 0=none, 1=alert, 2=pursuit, 3=high-heat
  let wantedTimer=0
  let lastReport=-10

  // Spawn 3 patrolling Police Interceptors across Kitano
  const spawns=[
    {z:440,dir:-1},
    {z:-120,dir:1},
    {z:-680,dir:-1}
  ]
  for(const sp of spawns){
    const built=buildPoliceCar()
    const x=bend(sp.z)+(sp.dir<0?-2.6:2.6)
    const y=world.floor(x,sp.z)
    built.mesh.position.set(x,y,sp.z)
    built.mesh.rotation.y=sp.dir<0?0:PI
    scene.add(built.mesh)
    units.push({
      mesh:built.mesh,redMat:built.redMat,blueMat:built.blueMat,
      x,z:sp.z,yaw:sp.dir<0?0:PI,speed:14,dir:sp.dir,
      mode:'patrol',lastHit:-10
    })
  }

  // Place live cycling Traffic Signals at major Kitano intersections
  const signals=[
    buildTrafficSignal(scene,world,8,-336,0),
    buildTrafficSignal(scene,world,8,-592,0),
    buildTrafficSignal(scene,world,8,-840,0),
    buildTrafficSignal(scene,world,-120,-968,PI/2)
  ]

  function reportIncident(severity=1,time=0){
    if(settings.policeEnabled===false)return
    if(time>0&&time-lastReport<1.4)return
    lastReport=time
    const prev=wanted
    wanted=clamp(wanted+severity,0,3)
    wantedTimer=18+wanted*8
    if(wanted>prev){
      notice?.(wanted===1?'POLICE ALERT ★':'POLICE PURSUIT '+'★'.repeat(wanted))
    }
  }

  function clearWanted(){
    wanted=0;wantedTimer=0
    for(const u of units)u.mode='patrol'
    siren.stop()
  }

  function update(dt,time,car,playing){
    // Cycle traffic signals: 0..10s green, 10..12.5s amber, 12.5..20s red
    const phase=time%20
    const isGreen=phase<10,isAmber=phase>=10&&phase<12.5,isRed=phase>=12.5
    for(let i=0;i<signals.length;i++){
      const s=signals[i]
      s.rMat.color.setHex(isRed?0xff2424:0x2b0808)
      s.yMat.color.setHex(isAmber?0xffc424:0x2b2008)
      s.gMat.color.setHex(isGreen?0x1aff72:0x082b16)
    }

    if(settings.policeEnabled===false){
      clearWanted()
      for(const u of units)u.mesh.visible=false
      return
    }
    for(const u of units)u.mesh.visible=true

    if(playing&&wanted>0){
      wantedTimer-=dt
      if(wantedTimer<=0)clearWanted()
    }

    const flash=sin(time*15)>0
    let nearestDist=Infinity

    for(let i=0;i<units.length;i++){
      const u=units[i]
      const distToPlayer=hypot(car.x-u.x,car.z-u.z)
      if(distToPlayer<nearestDist)nearestDist=distToPlayer

      // Alternating red/blue lightbar strobe
      if(wanted>0){
        u.redMat.color.setHex(flash?0xff1e1e:0x2a0808)
        u.blueMat.color.setHex(flash?0x081a33:0x1e8fff)
        u.mode='pursuit'
      }else{
        u.redMat.color.setHex(0x661111)
        u.blueMat.color.setHex(0x113366)
        u.mode='patrol'
      }

      if(!playing)continue

      if(u.mode==='patrol'){
        // Natural highway patrol along bend(z)
        u.z+=u.dir*15*dt
        if(u.z<-1150)u.dir=1
        if(u.z>1050)u.dir=-1
        const targetX=bend(u.z)+(u.dir<0?-2.6:2.6)
        u.x+=(targetX-u.x)*clamp(dt*4,0,1)
        u.yaw=u.dir<0?0:PI
        u.speed=15
      }else{
        // Active pursuit steering toward player vehicle
        const dx=car.x-u.x,dz=car.z-u.z
        const targetYaw=Math.atan2(-dx,-dz)
        const diff=angle(u.yaw,targetYaw)
        u.yaw+=clamp(diff,-dt*2.4,dt*2.4)
        const targetSpeed=distToPlayer>35?Math.min(58,28+wanted*9):Math.max(12,abs(car.speed)*0.95)
        u.speed+=(targetSpeed-u.speed)*clamp(dt*2.1,0,1)
        u.x+=-sin(u.yaw)*u.speed*dt
        u.z+=-cos(u.yaw)*u.speed*dt
        // Reset if too far behind so pursuit stays exciting
        if(distToPlayer>340){
          const behind=u.z+signOr(car.z-u.z,1)*95
          u.z=clamp(behind,-1250,1200)
          u.x=bend(u.z)+(i%2===0?-2.6:2.6)
        }
        // Collision with player vehicle
        if(distToPlayer<3.1&&time-u.lastHit>0.45){
          u.lastHit=time
          const rel=max(u.speed,abs(car.speed))
          onPoliceHit?.(u,rel,time)
        }
      }

      const y=world.floor(u.x,u.z)
      u.mesh.position.set(u.x,y,u.z)
      u.mesh.rotation.y=u.yaw
    }

    siren.update(playing&&wanted>0,nearestDist,time)
  }

  return {
    update,
    reportIncident,
    clearWanted,
    get wanted(){return wanted},
    get signalPhase(){return 'active'},
    get unitCount(){return units.length}
  }
}

function signOr(v,f){return v>=0?f:-f}
