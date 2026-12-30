import * as T from 'three'
import {PI,sin,cos,abs,bend,outer,mainWidth} from './atlas.js'
import {makeSoftDotTexture} from './smoke_fx.js'

function makeSignTexture(top,bottom,accent='#bcf5dc'){
  const c=document.createElement('canvas')
  c.width=512;c.height=160
  const g=c.getContext('2d')
  // Deep Japanese expressway green/slate plate
  const bg=g.createLinearGradient(0,0,0,160)
  bg.addColorStop(0,'#0c332c')
  bg.addColorStop(1,'#07211c')
  g.fillStyle=bg
  g.fillRect(0,0,512,160)
  g.strokeStyle=accent
  g.lineWidth=6
  g.strokeRect(8,8,496,144)
  g.fillStyle='#f4faf7'
  g.font='700 46px Barlow, Segoe UI, sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillText(top,256,64)
  g.fillStyle=accent
  g.font='600 28px Barlow, Segoe UI, sans-serif'
  g.fillText(bottom,256,118)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}

function buildGantry(scene,world,x,z,yaw,halfSpan,top,bottom,accent){
  const g=new T.Group()
  g.name='HighwayGantry / '+top
  const y=world.floor(x,z)
  g.position.set(x,y,z)
  g.rotation.y=yaw

  const steel=new T.MeshStandardMaterial({color:0x2a3136,roughness:0.48,metalness:0.72})
  const postGeo=new T.CylinderGeometry(0.2,0.25,7.4,8)
  const leftPost=new T.Mesh(postGeo,steel)
  leftPost.position.set(-halfSpan,3.7,0)
  const rightPost=new T.Mesh(postGeo,steel)
  rightPost.position.set(halfSpan,3.7,0)
  const beamGeo=new T.BoxGeometry(halfSpan*2+0.6,0.34,0.34)
  const beam=new T.Mesh(beamGeo,steel)
  beam.position.set(0,7.1,0)
  g.add(leftPost,rightPost,beam)

  // Double-sided backlit overhead sign
  const tex=makeSignTexture(top,bottom,accent)
  const signMat=new T.MeshStandardMaterial({
    map:tex,emissiveMap:tex,emissive:new T.Color(0xdcfef0),emissiveIntensity:0.25,
    roughness:0.35,metalness:0.15
  })
  const signGeo=new T.BoxGeometry(6.8,2.1,0.18)
  const sign=new T.Mesh(signGeo,signMat)
  sign.position.set(0,6.85,0)
  g.add(sign)

  // Tiny glowing amber clearance beacons on top corners
  const beaconMat=new T.MeshBasicMaterial({color:0xffb84d})
  const bGeo=new T.SphereGeometry(0.14,8,8)
  const bL=new T.Mesh(bGeo,beaconMat)
  bL.position.set(-3.3,8.02,0)
  const bR=new T.Mesh(bGeo,beaconMat)
  bR.position.set(3.3,8.02,0)
  g.add(bL,bR)

  scene.add(g)
  return {signMat,beaconMat}
}

function buildSpeedCamera(scene,world,x,z,side,label){
  const g=new T.Group()
  g.name='SpeedCamera / '+label
  const px=x+side*6.8
  const py=world.floor(px,z)
  g.position.set(px,py,z)

  const poleMat=new T.MeshStandardMaterial({color:0x363d42,roughness:0.45,metalness:0.75})
  const pole=new T.Mesh(new T.CylinderGeometry(0.1,0.13,4.6,8),poleMat)
  pole.position.y=2.3
  const arm=new T.Mesh(new T.BoxGeometry(1.9,0.12,0.12),poleMat)
  arm.position.set(-side*0.9,4.35,0)
  const box=new T.Mesh(new T.BoxGeometry(0.65,0.42,0.48),new T.MeshStandardMaterial({color:0x1b2024,roughness:0.4,metalness:0.6}))
  box.position.set(-side*1.55,4.28,0)
  const lensMat=new T.MeshBasicMaterial({color:0x6bd7ff})
  const lens=new T.Mesh(new T.CircleGeometry(0.11,12),lensMat)
  lens.position.set(-side*1.55,4.28,0.25)
  const lensBack=lens.clone()
  lensBack.position.z=-0.25
  lensBack.rotation.y=PI
  g.add(pole,arm,box,lens,lensBack)

  scene.add(g)
  return lensMat
}

function createAtmosphereParticles(scene){
  const COUNT=220
  const pos=new Float32Array(COUNT*3)
  const phase=new Float32Array(COUNT)
  for(let i=0;i<COUNT;i++){
    pos[i*3]=(Math.random()-0.5)*72
    pos[i*3+1]=0.6+Math.random()*9
    pos[i*3+2]=(Math.random()-0.5)*72
    phase[i]=Math.random()*PI*2
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  const mat=new T.PointsMaterial({
    color:0xbcf5dc,size:0.42,map:makeSoftDotTexture(),transparent:true,opacity:0,
    blending:T.AdditiveBlending,depthWrite:false,sizeAttenuation:true
  })
  const pts=new T.Points(geo,mat)
  pts.name='AtmosphereBokeh'
  pts.frustumCulled=false
  pts.visible=false
  scene.add(pts)
  return {pts,mat,pos,phase,geo}
}

// Fast instanced tire skidmark buffer (zero GC, follows road elevation)
function createSkidMarks(scene){
  const MAX=420
  const geo=new T.PlaneGeometry(0.32,0.88)
  geo.rotateX(-PI/2)
  const mat=new T.MeshBasicMaterial({
    color:0x0c0d0f,transparent:true,opacity:0.46,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4
  })
  const mesh=new T.InstancedMesh(geo,mat,MAX)
  mesh.name='TireSkidMarks'
  mesh.frustumCulled=false
  mesh.count=0
  scene.add(mesh)
  let cursor=0,count=0
  const dummy=new T.Object3D()
  function stamp(x,y,z,yaw){
    dummy.position.set(x,y+0.028,z)
    dummy.rotation.set(0,yaw,0)
    dummy.scale.set(1,1,1)
    dummy.updateMatrix()
    mesh.setMatrixAt(cursor,dummy.matrix)
    cursor=(cursor+1)%MAX
    if(count<MAX){count++;mesh.count=count}
    mesh.instanceMatrix.needsUpdate=true
  }
  return {stamp,mesh}
}

export function createWorldFX(scene,world){
  // Overhead highway gantries framing Kitano's major transitions
  const gantries=[
    buildGantry(scene,world,bend(720),720,0,mainWidth(720)+1.8,'KASUMI VALLEY','KITANO HWY ↑'),
    buildGantry(scene,world,bend(220),220,0,mainWidth(220)+1.8,'CEDAR GROVE','SPEED TRAP AHEAD','#ffdf7a'),
    buildGantry(scene,world,bend(-300),-300,0,mainWidth(-300)+1.8,'KITANO CITY','CENTRAL · SHINMACHI'),
    buildGantry(scene,world,-200,-976,PI/2,10.8,'SHINMACHI WEST','KAZEDRIFT CIRCUIT','#6bd7ff')
  ]

  // Physical 3D speed cameras matching SPEED_TRAPS in src/extras.js
  const cameras=[
    buildSpeedCamera(scene,world,bend(620),620,1,'Kasumi'),
    buildSpeedCamera(scene,world,bend(240),240,-1,'Cedar'),
    buildSpeedCamera(scene,world,bend(-140),-140,1,'North'),
    buildSpeedCamera(scene,world,outer(260,1),260,1,'Asahi')
  ]

  const atmo=createAtmosphereParticles(scene)
  const skids=createSkidMarks(scene)

  // Subtle dynamic cockpit dash glow light (only enabled in cockpit view!)
  const cockpitGlow=new T.PointLight(0x6bd7ff,0,2.8,1.5)
  cockpitGlow.name='CockpitAmbientGlow'
  scene.add(cockpitGlow)

  let skidDist=0,lastX=0,lastZ=0,hasLast=false

  function update(dt,time,car,inside,sky,camPos){
    const night=sky?.night??0
    const emissive=0.22+night*1.25
    for(let i=0;i<gantries.length;i++){
      gantries[i].signMat.emissiveIntensity=emissive
    }

    // Pulse speed camera lenses subtly at night/dusk
    const pulse=Math.sin(time*4.5)>0.85?0xff4d4d:0x6bd7ff
    for(let i=0;i<cameras.length;i++)cameras[i].color.setHex(pulse)

    // Atmospheric drifting bokeh/fireflies at dusk, rain & night
    const showAtmo=night>0.08
    atmo.pts.visible=showAtmo
    if(showAtmo){
      atmo.mat.opacity=Math.min(0.55,night*0.62)
      atmo.pts.position.set(Math.floor(camPos.x/16)*16,0,Math.floor(camPos.z/16)*16)
      for(let i=0;i<atmo.phase.length;i++){
        const k=i*3+1
        atmo.pos[k]+=Math.sin(time*0.7+atmo.phase[i])*dt*0.25
      }
      atmo.geo.attributes.position.needsUpdate=true
    }

    // Dynamic cockpit ambient glow tied to RPM & Nitro
    if(inside){
      const s=sin(car.yaw),c=cos(car.yaw)
      cockpitGlow.position.set(car.x-s*0.55,world.floor(car.x,car.z)+1.02,car.z-c*0.55)
      const isNitro=car.nitroActive>0.05
      cockpitGlow.color.setHex(isNitro?0x48c4ff:car.rpm>6600?0xff5555:0xbcf5dc)
      cockpitGlow.intensity=isNitro?2.2:0.65+night*0.9
    }else{
      cockpitGlow.intensity=0
    }

    // Persistent tire skidmarks during drifting, handbrake, or hard braking at speed
    const speed=abs(car.speed)
    if(hasLast&&speed>6&&(car.drifting||car.handbrake||(car.brakeLoad>0.55&&speed>14))){
      const dx=car.x-lastX,dz=car.z-lastZ
      skidDist+=Math.hypot(dx,dz)
      if(skidDist>=0.52){
        skidDist=0
        const s=sin(car.yaw),c=cos(car.yaw)
        const rearX=car.x+s*1.42,rearZ=car.z+c*1.42
        const y=world.floor(car.x,car.z)
        // Left & right rear tire tracks
        skids.stamp(rearX-c*0.84,y,rearZ+s*0.84,car.yaw)
        skids.stamp(rearX+c*0.84,y,rearZ-s*0.84,car.yaw)
      }
    }
    lastX=car.x;lastZ=car.z;hasLast=true
  }

  return {update}
}
