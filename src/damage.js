import * as T from 'three'
import {clamp,sin,cos,abs,max,min,hypot} from './atlas.js'
import {makeSoftDotTexture,makeShardTexture,createSmokePool} from './smoke_fx.js'

const DEFORM_MATS=new Set([
  'Paint','Carbon1','Coloured','LightA','Base','BadgeB','badge.001','col2','redlight','whitelight'
])

// Specific GLB object IDs mapped to detachable component groups
const DETACH_SPECS=[
  {key:'frontBumper',label:'Front Bumper',ids:['Object_20','Object_23','Object_41'],zone:'frontBumper',threshold:58,minSpeed:13,dir:[0,0,-1],kind:'front'},
  {key:'rearWing',label:'Rear Wing',ids:['Object_24','Object_25'],zone:'rearBumper',threshold:46,minSpeed:11,dir:[0,0,1],kind:'rear'},
  {key:'rearBumper',label:'Rear Diffuser',ids:['Object_21','Object_28'],zone:'rearBumper',threshold:62,minSpeed:14,dir:[0,0,1],kind:'rear'},
  {key:'headlights',label:'Headlight',ids:['Object_16'],zone:'headlights',threshold:55,minSpeed:12,dir:[0,0,-1],kind:'light'},
  {key:'taillights',label:'Taillight',ids:['Object_15'],zone:'taillights',threshold:55,minSpeed:12,dir:[0,0,1],kind:'light'},
  {key:'sideSkirt',label:'Side Skirt',ids:['Object_22'],zone:'sideSkirts',threshold:68,minSpeed:15,dir:[0,0,0],kind:'side'},
  {key:'rightPanel',label:'Right Fender',ids:['Object_43'],zone:'rightFender',threshold:74,minSpeed:18,dir:[1,0,0],kind:'side'}
]

// Wheel rims mapped from exact GLB inspection
const WHEEL_RIM_IDS={
  fl:['Object_52','Object_53'],
  fr:['Object_48','Object_49'],
  rl:['Object_54','Object_55'],
  rr:['Object_50','Object_51']
}

// Deterministic crumple crease so dents look like folded metal, not spheres
function crease(x,y,z){
  return (sin(x*17.3+y*11.7)*cos(z*13.1+x*7.9)+sin(y*23.5-z*19.2)*0.5)*0.34
}

// Synthesized Web Audio crash SFX (impact thud, metal crunch, glass shatter, clatter)
function createCrashSfx(settings){
  let ctx=null
  let noiseBuf=null
  function ensure(){
    if(!ctx){
      const AC=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!AC)return null
      ctx=new AC()
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{})
    if(!noiseBuf&&ctx){
      const len=Math.floor(ctx.sampleRate*0.6)
      noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate)
      const d=noiseBuf.getChannelData(0)
      for(let i=0;i<len;i++)d[i]=Math.random()*2-1
    }
    return ctx
  }
  const vol=(s=1)=>clamp((settings?.volume??0.63)*s,0,1)
  function playImpact(power){
    const c=ensure();if(!c||!noiseBuf)return
    const t=c.currentTime
    // Heavy low thud
    const o=c.createOscillator(),og=c.createGain()
    o.type='triangle'
    o.frequency.setValueAtTime(115+power*45,t)
    o.frequency.exponentialRampToValueAtTime(28,t+0.26+power*0.18)
    og.gain.setValueAtTime(0.001,t)
    og.gain.linearRampToValueAtTime(vol(0.32*power+0.12),t+0.01)
    og.gain.exponentialRampToValueAtTime(0.0001,t+0.34+power*0.18)
    o.connect(og).connect(c.destination)
    o.start(t);o.stop(t+0.55)

    // Metallic crunch & scrape noise
    const n=c.createBufferSource(),f=c.createBiquadFilter(),ng=c.createGain()
    n.buffer=noiseBuf
    f.type='bandpass';f.frequency.setValueAtTime(680+power*900,t);f.Q.value=1.4
    ng.gain.setValueAtTime(0.001,t)
    ng.gain.linearRampToValueAtTime(vol(0.28*power+0.06),t+0.012)
    ng.gain.exponentialRampToValueAtTime(0.0001,t+0.28+power*0.32)
    n.connect(f).connect(ng).connect(c.destination)
    n.start(t);n.stop(t+0.6)
  }
  function playGlass(){
    const c=ensure();if(!c||!noiseBuf)return
    const t=c.currentTime
    for(let i=0;i<3;i++){
      const d=i*0.035
      const n=c.createBufferSource(),f=c.createBiquadFilter(),ng=c.createGain()
      n.buffer=noiseBuf
      f.type='highpass';f.frequency.value=3200+i*1100
      ng.gain.setValueAtTime(0.001,t+d)
      ng.gain.linearRampToValueAtTime(vol(0.16),t+d+0.005)
      ng.gain.exponentialRampToValueAtTime(0.0001,t+d+0.14+Math.random()*0.08)
      n.connect(f).connect(ng).connect(c.destination)
      n.start(t+d);n.stop(t+d+0.28)
    }
  }
  function playClatter(){
    const c=ensure();if(!c||!noiseBuf)return
    const t=c.currentTime
    const n=c.createBufferSource(),f=c.createBiquadFilter(),ng=c.createGain()
    n.buffer=noiseBuf
    f.type='bandpass';f.frequency.value=1400+Math.random()*700;f.Q.value=2.5
    ng.gain.setValueAtTime(0.001,t)
    ng.gain.linearRampToValueAtTime(vol(0.07),t+0.004)
    ng.gain.exponentialRampToValueAtTime(0.0001,t+0.11)
    n.connect(f).connect(ng).connect(c.destination)
    n.start(t);n.stop(t+0.13)
  }
  return {playImpact,playGlass,playClatter}
}

// Procedural spiderweb cracked-glass CanvasTexture
function makeCrackTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=512
  const g=c.getContext('2d')
  g.clearRect(0,0,512,512)
  function spider(cx,cy,rad,rays){
    g.strokeStyle='rgba(235,248,255,0.88)'
    g.lineWidth=2.1
    for(let i=0;i<rays;i++){
      const a=(i/rays)*Math.PI*2+(Math.random()-0.5)*0.25
      g.beginPath();g.moveTo(cx,cy)
      let x=cx,y=cy
      for(let s=1;s<=5;s++){
        const r=rad*(s/5)
        x=cx+Math.cos(a+(Math.random()-0.5)*0.18)*r
        y=cy+Math.sin(a+(Math.random()-0.5)*0.18)*r
        g.lineTo(x,y)
      }
      g.stroke()
    }
    g.lineWidth=1.2
    g.strokeStyle='rgba(220,242,255,0.62)'
    for(let ring=1;ring<=4;ring++){
      const r=rad*(ring/4.5)
      g.beginPath()
      for(let i=0;i<=rays;i++){
        const a=(i/rays)*Math.PI*2
        const rr=r*(0.82+Math.random()*0.32)
        const px=cx+Math.cos(a)*rr,py=cy+Math.sin(a)*rr
        if(i===0)g.moveTo(px,py);else g.lineTo(px,py)
      }
      g.stroke()
    }
  }
  spider(170,220,165,11)
  spider(350,270,130,9)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

function makePool(scene,maxCount,color,size,opacity,additive,mapTex){
  const pos=new Float32Array(maxCount*3)
  for(let i=0;i<maxCount;i++)pos[i*3+1]=-999
  const vel=new Float32Array(maxCount*3)
  const life=new Float32Array(maxCount)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  const mat=new T.PointsMaterial({
    color,size,map:mapTex||null,transparent:true,opacity,depthWrite:false,sizeAttenuation:true,
    blending:additive?T.AdditiveBlending:T.NormalBlending
  })
  const pts=new T.Points(geo,mat)
  pts.frustumCulled=false
  scene.add(pts)
  let cursor=0
  return {
    pts,pos,vel,life,geo,mat,
    emit(wx,wy,wz,nx,ny,nz,count,speedBase,spread,lifeMin,lifeSpan){
      for(let i=0;i<count;i++){
        const idx=cursor
        cursor=(cursor+1)%maxCount
        const k=idx*3
        pos[k]=wx+(Math.random()-0.5)*0.4
        pos[k+1]=wy+(Math.random()-0.5)*0.25
        pos[k+2]=wz+(Math.random()-0.5)*0.4
        const sp=speedBase*(0.55+Math.random()*0.9)
        vel[k]=nx*sp+(Math.random()-0.5)*spread
        vel[k+1]=ny*sp+Math.random()*spread*0.65
        vel[k+2]=nz*sp+(Math.random()-0.5)*spread
        life[idx]=lifeMin+Math.random()*lifeSpan
      }
      geo.attributes.position.needsUpdate=true
    },
    step(dt,gravity){
      let dirty=false
      for(let i=0;i<maxCount;i++){
        if(life[i]<=0)continue
        life[i]-=dt
        const k=i*3
        if(life[i]<=0){
          pos[k+1]=-999
        }else{
          vel[k+1]-=gravity*dt
          pos[k]+=vel[k]*dt
          pos[k+1]+=vel[k+1]*dt
          pos[k+2]+=vel[k+2]*dt
        }
        dirty=true
      }
      if(dirty)geo.attributes.position.needsUpdate=true
    },
    clear(){
      life.fill(0)
      for(let i=0;i<maxCount;i++)pos[i*3+1]=-999
      geo.attributes.position.needsUpdate=true
    }
  }
}

export function createDamageSystem(scene,bmw,world,settings,notice){
  const sfx=createCrashSfx(settings)
  const panels=[]
  const byName=new Map()
  const hiddenOriginals=[]
  const detachedKeys=new Set()
  const debris=[] // Active rigid-body-style flying/bouncing detached parts
  const MAX_DEBRIS=24

  const zones={
    frontBumper:0,rearBumper:0,hood:0,trunk:0,
    leftDoor:0,rightDoor:0,leftFender:0,rightFender:0,
    sideSkirts:0,roof:0,headlights:0,taillights:0,
    windshield:0,rearGlass:0,sideGlass:0
  }
  const wheels={fl:0,fr:0,rl:0,rr:0}
  const wheelDetached={fl:false,fr:false,rl:false,rr:false}
  let health=100
  let level=0
  let lastHitTime=-10
  let lastClatter=-10
  let glassCracked=false
  let engineFailed=false
  let smokeTimer=0

  // Snapshot original exterior mesh vertex buffers
  let windowMesh=null
  let origWindowMat=null
  let crackedWindowMat=null
  const crackTex=makeCrackTexture()

  if(bmw.model){
    bmw.model.traverse(o=>{
      if(o.name)byName.set(o.name,o)
      if(!o.isMesh||!o.geometry?.attributes?.position)return
      const matName=o.material?.name||''
      if(o.name==='Object_45'){
        windowMesh=o
        origWindowMat=o.material
        crackedWindowMat=origWindowMat.clone()
        crackedWindowMat.map=crackTex
        crackedWindowMat.transparent=true
        crackedWindowMat.opacity=0.88
      }
      if(!DEFORM_MATS.has(matName))return
      const geo=o.geometry
      const pos=geo.attributes.position
      if(!pos||pos.count<12||pos.count>60000)return
      if(!geo.boundingBox)geo.computeBoundingBox()
      const sz=new T.Vector3()
      geo.boundingBox.getSize(sz)
      if(max(sz.x,sz.y,sz.z)<0.18)return
      panels.push({
        mesh:o,geo,pos,
        orig:new Float32Array(pos.array),
        disp:new Float32Array(pos.array.length)
      })
    })
  }

  // Textured GPU particle systems (zero square blocks!)
  const dotTex=makeSoftDotTexture()
  const shardTex=makeShardTexture()
  const sparks=makePool(scene,180,0xffbe44,0.28,0.96,true,dotTex)
  const glassShards=makePool(scene,120,0xc6eeff,0.20,0.92,true,shardTex)
  const chips=makePool(scene,90,0x2b3e52,0.24,0.88,false,shardTex)
  // Soft organic billboard sprite smoke pool (engine smoke, tyre smoke, crash dust)
  const smokePool=createSmokePool(scene,110)

  // Spawn a physical flying & bouncing detached part
  function spawnDebrisFromMesh(origObj,vx,vy,vz,spinMag){
    if(!origObj||debris.length>=MAX_DEBRIS)return
    origObj.updateMatrixWorld(true)
    const clone=origObj.clone()
    const wPos=new T.Vector3(),wQuat=new T.Quaternion(),wScale=new T.Vector3()
    origObj.matrixWorld.decompose(wPos,wQuat,wScale)
    clone.position.copy(wPos)
    clone.quaternion.copy(wQuat)
    clone.scale.copy(wScale)
    clone.visible=true
    scene.add(clone)
    debris.push({
      obj:clone,
      vx:vx+(Math.random()-0.5)*5,
      vy:vy+3.2+Math.random()*3.8,
      vz:vz+(Math.random()-0.5)*5,
      rx:(Math.random()-0.5)*spinMag,
      ry:(Math.random()-0.5)*spinMag,
      rz:(Math.random()-0.5)*spinMag,
      bounces:0,
      settled:false
    })
  }

  // Procedural tumbling panel (hood/trunk/door/mirror fragment)
  function spawnProceduralPart(wx,wy,wz,w,h,d,colorHex,vx,vy,vz,spinMag){
    if(debris.length>=MAX_DEBRIS)return
    const mat=new T.MeshStandardMaterial({color:colorHex,roughness:0.35,metalness:0.55})
    const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat)
    mesh.position.set(wx,wy,wz)
    mesh.castShadow=true
    scene.add(mesh)
    debris.push({
      obj:mesh,
      vx:vx+(Math.random()-0.5)*6,
      vy:vy+3.5+Math.random()*4,
      vz:vz+(Math.random()-0.5)*6,
      rx:(Math.random()-0.5)*spinMag,
      ry:(Math.random()-0.5)*spinMag,
      rz:(Math.random()-0.5)*spinMag,
      bounces:0,
      settled:false
    })
  }

  function detachSpec(spec,car,wx,wy,wz,power,dirX,dirZ){
    if(detachedKeys.has(spec.key))return
    detachedKeys.add(spec.key)
    const s=sin(car.yaw),c=cos(car.yaw)
    const launch=5+power*14
    const vx=s*launch*dirZ-c*launch*dirX
    const vz=c*launch*dirZ+s*launch*dirX
    let any=false
    for(const id of spec.ids){
      const obj=byName.get(id)
      if(!obj||!obj.visible)continue
      spawnDebrisFromMesh(obj,vx,2+power*5,vz,7+power*8)
      obj.visible=false
      hiddenOriginals.push(obj)
      any=true
    }
    if(any){
      sfx.playClatter()
      notice?.(spec.label.toUpperCase()+' DETACHED!')
    }
  }

  function detachWheel(corner,car,power){
    if(wheelDetached[corner])return
    wheelDetached[corner]=true
    const ids=WHEEL_RIM_IDS[corner]||[]
    const s=sin(car.yaw),c=cos(car.yaw)
    const side=corner.endsWith('l')?-1:1
    const vx=c*side*(6+power*10)+(Math.random()-0.5)*4
    const vz=-s*side*(6+power*10)+(Math.random()-0.5)*4
    for(const id of ids){
      const obj=byName.get(id)
      if(!obj||!obj.visible)continue
      spawnDebrisFromMesh(obj,vx,3.5+power*3,vz,10+power*8)
      obj.visible=false
      hiddenOriginals.push(obj)
    }
    notice?.('WHEEL DETACHED ('+corner.toUpperCase()+')!')
  }

  function computeLevel(){
    const avg=100-health
    if(avg<5)return 0
    if(avg<20)return 1
    if(avg<38)return 2
    if(avg<58)return 3
    if(avg<80)return 4
    return 5
  }

  const tmpLocal=new T.Vector3()
  const tmpNorm=new T.Vector3()
  const invMat=new T.Matrix4()

  /**
   * Apply full collision damage (deformation, detachables, glass, wheels, particles, SFX).
   */
  function hit(wx,wy,wz,speed,dirX,dirZ,car,now=0){
    // Guard against small bumps & per-frame duplicate damage
    if(speed<2.2)return 0
    if(now>0&&now-lastHitTime<0.26)return 0
    if(now>0)lastHitTime=now

    const power=clamp((speed-2.2)/26,0,1)
    const amt=power*(12+power*24)

    // Component-specific directional damage
    if(abs(dirZ)>=abs(dirX)){
      if(dirZ<0){
        zones.frontBumper=min(100,zones.frontBumper+amt*1.25)
        zones.hood=min(100,zones.hood+amt*0.85)
        zones.headlights=min(100,zones.headlights+amt*1.1)
        zones.leftFender=min(100,zones.leftFender+amt*0.4)
        zones.rightFender=min(100,zones.rightFender+amt*0.4)
        zones.windshield=min(100,zones.windshield+amt*0.55)
        if(dirX<0.25)wheels.fl=min(100,wheels.fl+amt*0.65)
        if(dirX>-0.25)wheels.fr=min(100,wheels.fr+amt*0.65)
      }else{
        zones.rearBumper=min(100,zones.rearBumper+amt*1.25)
        zones.trunk=min(100,zones.trunk+amt*0.8)
        zones.taillights=min(100,zones.taillights+amt*1.15)
        zones.rearGlass=min(100,zones.rearGlass+amt*0.5)
        if(dirX<0.25)wheels.rl=min(100,wheels.rl+amt*0.55)
        if(dirX>-0.25)wheels.rr=min(100,wheels.rr+amt*0.55)
      }
    }else if(dirX<0){
      zones.leftDoor=min(100,zones.leftDoor+amt*1.15)
      zones.leftFender=min(100,zones.leftFender+amt*0.75)
      zones.sideSkirts=min(100,zones.sideSkirts+amt*0.9)
      zones.sideGlass=min(100,zones.sideGlass+amt*0.85)
      wheels.fl=min(100,wheels.fl+amt*0.45)
      wheels.rl=min(100,wheels.rl+amt*0.45)
    }else{
      zones.rightDoor=min(100,zones.rightDoor+amt*1.15)
      zones.rightFender=min(100,zones.rightFender+amt*0.75)
      zones.sideSkirts=min(100,zones.sideSkirts+amt*0.9)
      zones.sideGlass=min(100,zones.sideGlass+amt*0.85)
      wheels.fr=min(100,wheels.fr+amt*0.45)
      wheels.rr=min(100,wheels.rr+amt*0.45)
    }

    // Extreme hit also stresses roof slightly
    if(power>0.82)zones.roof=min(100,zones.roof+amt*0.45)

    // Weighted overall vehicle health
    const total=(
      zones.frontBumper+zones.rearBumper+zones.hood+zones.trunk+
      zones.leftDoor+zones.rightDoor+zones.leftFender+zones.rightFender+
      zones.sideSkirts+zones.roof+zones.headlights+zones.taillights
    )/12
    health=clamp(100-total*1.15,0,100)
    const prevLevel=level
    level=computeLevel()
    if(level===5&&!engineFailed){
      engineFailed=true
      notice?.('ENGINE FAILURE · Press V to Repair')
    }else if(level>prevLevel&&level>=2){
      notice?.('DAMAGE LEVEL '+level+' / 5')
    }

    // Glass cracking & shatter particles
    const maxGlass=max(zones.windshield,zones.rearGlass,zones.sideGlass)
    if(maxGlass>35&&!glassCracked&&windowMesh&&crackedWindowMat){
      glassCracked=true
      windowMesh.material=crackedWindowMat
      sfx.playGlass()
      glassShards.emit(wx,wy+0.35,wz,-dirX*0.5,0.5,-dirZ*0.5,38,7,8,0.5,0.7)
    }else if(maxGlass>25&&power>0.4){
      sfx.playGlass()
      glassShards.emit(wx,wy+0.35,wz,-dirX*0.5,0.5,-dirZ*0.5,18,6,7,0.4,0.5)
    }

    // Crash particles scaled to impact intensity
    sparks.emit(wx,wy,wz,-dirX*0.5,0.4,-dirZ*0.5,Math.round(14+power*32),8+power*8,9,0.22,0.45)
    chips.emit(wx,wy+0.15,wz,-dirX*0.5,0.6,-dirZ*0.5,Math.round(6+power*18),5+power*7,8,0.55,0.8)
    // Soft brownish-grey crash dust plumes blooming outward
    const dustCount=Math.round(4+power*8)
    for(let i=0;i<dustCount;i++){
      smokePool.emit({
        x:wx,y:wy-0.12,z:wz,
        vx:-dirX*(2+power*4)+(Math.random()-0.5)*3,
        vy:0.6+Math.random()*1.4,
        vz:-dirZ*(2+power*4)+(Math.random()-0.5)*3,
        color:0xa89f91,size0:0.65,size1:3.2+power*2.4,
        opacity:0.32+power*0.18,life:1.3+Math.random()*0.9,turb:0.85,drag:1.7
      })
    }
    sfx.playImpact(power)

    // Real-time mesh vertex deformation
    const radius=0.62+power*0.72
    const maxPush=0.14+power*0.26
    const r2=radius*radius
    const root=bmw.root
    root.updateMatrixWorld(true)
    const impactWorld=new T.Vector3(wx,wy,wz)
    const pushWorld=new T.Vector3(-dirX,0.08,-dirZ).normalize()

    for(let p=0;p<panels.length;p++){
      const panel=panels[p]
      if(!panel.mesh.visible)continue
      invMat.copy(panel.mesh.matrixWorld).invert()
      tmpLocal.copy(impactWorld).applyMatrix4(invMat)
      tmpNorm.copy(pushWorld).transformDirection(invMat).normalize()
      const arr=panel.pos.array
      const disp=panel.disp
      const orig=panel.orig
      let dirty=false
      for(let i=0;i<arr.length;i+=3){
        const dx=arr[i]-tmpLocal.x
        const dy=arr[i+1]-tmpLocal.y
        const dz=arr[i+2]-tmpLocal.z
        const d2=dx*dx+dy*dy+dz*dz
        if(d2>r2)continue
        const dist=Math.sqrt(d2)
        const fall=1-dist/radius
        const w=fall*fall*(0.84+crease(orig[i],orig[i+1],orig[i+2]))
        const push=maxPush*w
        const ndx=disp[i]+tmpNorm.x*push
        const ndy=disp[i+1]+tmpNorm.y*push
        const ndz=disp[i+2]+tmpNorm.z*push
        const len=hypot(ndx,ndy,ndz)
        const lim=0.38
        const sc=len>lim?lim/len:1
        disp[i]=ndx*sc;disp[i+1]=ndy*sc;disp[i+2]=ndz*sc
        arr[i]=orig[i]+disp[i];arr[i+1]=orig[i+1]+disp[i+1];arr[i+2]=orig[i+2]+disp[i+2]
        dirty=true
      }
      if(dirty){
        panel.pos.needsUpdate=true
        panel.geo.computeVertexNormals()
      }
    }

    // Check detachable parts thresholds
    if(car){
      for(const spec of DETACH_SPECS){
        if(zones[spec.zone]>=spec.threshold&&speed>=spec.minSpeed){
          detachSpec(spec,car,wx,wy,wz,power,dirX,dirZ)
        }
      }
      // Procedural flying mirror/hood/trunk/door panels on heavy hits
      if(zones.leftDoor>42&&!detachedKeys.has('mirrorL')){
        detachedKeys.add('mirrorL')
        spawnProceduralPart(wx,wy+0.25,wz,0.22,0.12,0.16,0x1a1f24,-dirX*5,3,-dirZ*4,12)
        notice?.('LEFT MIRROR TORN OFF!')
      }
      if(zones.rightDoor>42&&!detachedKeys.has('mirrorR')){
        detachedKeys.add('mirrorR')
        spawnProceduralPart(wx,wy+0.25,wz,0.22,0.12,0.16,0x1a1f24,-dirX*5,3,-dirZ*4,12)
        notice?.('RIGHT MIRROR TORN OFF!')
      }
      if(zones.hood>78&&speed>=18&&!detachedKeys.has('hoodDebris')){
        detachedKeys.add('hoodDebris')
        spawnProceduralPart(wx,wy+0.4,wz,1.35,0.08,1.15,0x235988,-dirX*4,5,-dirZ*6,8)
      }
      if(zones.trunk>78&&speed>=18&&!detachedKeys.has('trunkDebris')){
        detachedKeys.add('trunkDebris')
        spawnProceduralPart(wx,wy+0.4,wz,1.25,0.08,0.85,0x235988,-dirX*4,4.5,-dirZ*6,8)
      }
      // Extreme wheel detachment (threshold 92% on a corner wheel)
      for(const corner of ['fl','fr','rl','rr']){
        if(wheels[corner]>=92&&speed>=20)detachWheel(corner,car,power)
      }
    }

    return power
  }

  function repair(){
    for(let p=0;p<panels.length;p++){
      const panel=panels[p]
      panel.pos.array.set(panel.orig)
      panel.disp.fill(0)
      panel.pos.needsUpdate=true
      panel.geo.computeVertexNormals()
    }
    for(const obj of hiddenOriginals)obj.visible=true
    hiddenOriginals.length=0
    detachedKeys.clear()
    for(const d of debris){
      scene.remove(d.obj)
    }
    debris.length=0
    for(const k of Object.keys(zones))zones[k]=0
    for(const k of Object.keys(wheels)){wheels[k]=0;wheelDetached[k]=false}
    if(windowMesh&&origWindowMat)windowMesh.material=origWindowMat
    glassCracked=false
    engineFailed=false
    health=100
    level=0
    sparks.clear();glassShards.clear();chips.clear();smokePool.clear()
  }

  let tyreTimer=0
  function update(dt,car,time=0,wind=null){
    if(dt<=0)return
    sparks.step(dt,18)
    glassShards.step(dt,14)
    chips.step(dt,19)
    smokePool.update(dt,time,wind,car?.speed||0)

    // Update physical flying/bouncing/sliding detached parts
    for(let i=0;i<debris.length;i++){
      const d=debris[i]
      if(d.settled)continue
      d.vy-=19.5*dt
      d.obj.position.x+=d.vx*dt
      d.obj.position.y+=d.vy*dt
      d.obj.position.z+=d.vz*dt
      d.obj.rotation.x+=d.rx*dt
      d.obj.rotation.y+=d.ry*dt
      d.obj.rotation.z+=d.rz*dt

      const groundY=(world?.floor?world.floor(d.obj.position.x,d.obj.position.z):0)+0.12
      if(d.obj.position.y<=groundY){
        d.obj.position.y=groundY
        if(abs(d.vy)>1.4&&d.bounces<4){
          d.vy=-d.vy*0.36
          d.vx*=0.68;d.vz*=0.68
          d.rx*=0.62;d.ry*=0.62;d.rz*=0.62
          d.bounces++
          if(time-lastClatter>0.12){lastClatter=time;sfx.playClatter()}
        }else{
          d.vy=0
          d.vx*=0.84;d.vz*=0.84
          d.rx*=0.72;d.ry*=0.72;d.rz*=0.72
          if(hypot(d.vx,d.vz)<0.18&&d.bounces>=2)d.settled=true
        }
      }
    }

    // Organic engine smoke (light grey -> thick grey -> dark charcoal/black) with vehicle momentum
    const frontDmg=max(zones.frontBumper,zones.hood)
    if(frontDmg>24||engineFailed){
      smokeTimer+=dt
      const rate=engineFailed?0.055:frontDmg>68?0.08:frontDmg>45?0.13:0.24
      if(smokeTimer>=rate){
        smokeTimer=0
        const s=sin(car.yaw),c=cos(car.yaw)
        const carVx=-s*car.speed*0.42,carVz=-c*car.speed*0.42
        const color=engineFailed?0x262b30:frontDmg>68?0x454c52:frontDmg>45?0x8a939a:0xc4cdd3
        const op=engineFailed?0.56:frontDmg>68?0.44:frontDmg>45?0.34:0.22
        smokePool.emit({
          x:car.x-s*1.68,y:bmw.root.position.y+0.88,z:car.z-c*1.68,
          vx:carVx,vy:engineFailed?2.1:1.45,vz:carVz,
          color,size0:engineFailed?0.55:0.36,size1:engineFailed?3.6:frontDmg>68?2.9:2.1,
          opacity:op,life:1.7+Math.random()*1.1,turb:engineFailed?1.2:0.75,drag:1.25
        })
      }
    }

    // Soft white/light-grey tyre smoke during heavy drifting, handbrake, or wheelspin
    const spd=abs(car.speed)
    if((car.drifting||car.handbrake)&&spd>5){
      tyreTimer+=dt
      if(tyreTimer>=0.05){
        tyreTimer=0
        const s=sin(car.yaw),c=cos(car.yaw)
        const rx=car.x+s*1.42,rz=car.z+c*1.42,ry=bmw.root.position.y+0.18
        for(const side of [-0.88,0.88]){
          smokePool.emit({
            x:rx+c*side,y:ry,z:rz-s*side,
            vx:-s*car.speed*0.22,vy:0.55,vz:-c*car.speed*0.22,
            color:0xe8edf0,size0:0.38,size1:2.35,
            opacity:0.32,life:1.2+Math.random()*0.7,turb:0.9,drag:1.8
          })
        }
      }
    }
  }

  // Handling modifiers returned safely so healthy cars drive 100% untouched
  function getHandlingPenalty(){
    if(health>=95)return {speedMult:1,steerPull:0,failed:false}
    const dmg=(100-health)/100
    const leftW=(wheels.fl+wheels.rl)*0.5
    const rightW=(wheels.fr+wheels.rr)*0.5
    const steerPull=clamp((rightW-leftW)*0.0014,-0.12,0.12)
    return {
      speedMult:engineFailed?0.12:clamp(1-dmg*0.28,0.68,1),
      steerPull,
      failed:engineFailed
    }
  }

  return {
    hit,
    repair,
    update,
    getHandlingPenalty,
    zones,
    wheels,
    wheelDetached,
    get health(){return Math.round(health)},
    get level(){return level},
    get detachedCount(){return detachedKeys.size},
    get panelCount(){return panels.length},
    get damaged(){return health<99.5},
    get lightsBroken(){return {front:zones.headlights>=55,rear:zones.taillights>=55}},
    get engineFailed(){return engineFailed}
  }
}
