import * as T from 'three'
import {PI,sin,cos,abs,max,hypot,clamp,bend,outer,mainWidth,rand} from './atlas.js'

const PROP_KINDS={
  sign:{mass:1.0,restitution:0.32,drag:0.78,damageFactor:0.25,color:0xdde6eb},
  cone:{mass:0.3,restitution:0.46,drag:0.72,damageFactor:0.0,color:0xff6a1a},
  barrier:{mass:1.4,restitution:0.26,drag:0.74,damageFactor:0.38,color:0xf2f2f2},
  bin:{mass:0.8,restitution:0.35,drag:0.76,damageFactor:0.18,color:0x3f6b5c},
  crate:{mass:0.7,restitution:0.24,drag:0.70,damageFactor:0.14,color:0xa87c4f},
  lamp:{mass:2.2,restitution:0.22,drag:0.80,damageFactor:0.55,color:0x3c444a},
  fence:{mass:1.1,restitution:0.25,drag:0.72,damageFactor:0.22,color:0x8c7a62}
}

function makePropMesh(kind){
  const g=new T.Group()
  if(kind==='sign'){
    const pole=new T.Mesh(new T.CylinderGeometry(0.055,0.065,2.6,6),new T.MeshStandardMaterial({color:0x78828a,metalness:0.7,roughness:0.4}))
    pole.position.y=1.3
    const plate=new T.Mesh(new T.BoxGeometry(0.75,0.75,0.06),new T.MeshStandardMaterial({color:0xe83b3b,roughness:0.35,metalness:0.2}))
    plate.position.y=2.45
    const bar=new T.Mesh(new T.BoxGeometry(0.5,0.16,0.07),new T.MeshBasicMaterial({color:0xffffff}))
    bar.position.y=2.45
    g.add(pole,plate,bar)
    return {mesh:g,radius:0.45,height:2.8}
  }
  if(kind==='cone'){
    const base=new T.Mesh(new T.BoxGeometry(0.42,0.05,0.42),new T.MeshStandardMaterial({color:0x1f2326,roughness:0.85}))
    base.position.y=0.025
    const cone=new T.Mesh(new T.ConeGeometry(0.18,0.68,8),new T.MeshStandardMaterial({color:0xff5a14,roughness:0.5}))
    cone.position.y=0.38
    const band=new T.Mesh(new T.CylinderGeometry(0.105,0.135,0.14,8),new T.MeshBasicMaterial({color:0xf4f4f4}))
    band.position.y=0.42
    g.add(base,cone,band)
    return {mesh:g,radius:0.35,height:0.72}
  }
  if(kind==='barrier'){
    const mat=new T.MeshStandardMaterial({color:0xf0f2f2,roughness:0.55})
    const orange=new T.MeshStandardMaterial({color:0xff6619,roughness:0.45})
    const plank=new T.Mesh(new T.BoxGeometry(1.9,0.34,0.12),mat)
    plank.position.y=0.72
    const stripe=new T.Mesh(new T.BoxGeometry(0.8,0.35,0.13),orange)
    stripe.position.y=0.72
    const legL=new T.Mesh(new T.BoxGeometry(0.12,0.92,0.52),mat)
    legL.position.set(-0.78,0.46,0)
    const legR=legL.clone()
    legR.position.x=0.78
    g.add(plank,stripe,legL,legR)
    return {mesh:g,radius:1.05,height:0.95}
  }
  if(kind==='bin'){
    const body=new T.Mesh(new T.CylinderGeometry(0.32,0.28,0.96,10),new T.MeshStandardMaterial({color:0x32594d,roughness:0.5,metalness:0.35}))
    body.position.y=0.48
    const lid=new T.Mesh(new T.CylinderGeometry(0.34,0.34,0.1,10),new T.MeshStandardMaterial({color:0x1b2b26,roughness:0.45,metalness:0.4}))
    lid.position.y=0.98
    g.add(body,lid)
    return {mesh:g,radius:0.42,height:1.05}
  }
  if(kind==='crate'){
    const box=new T.Mesh(new T.BoxGeometry(0.82,0.72,0.82),new T.MeshStandardMaterial({color:0x9e7142,roughness:0.86,metalness:0.05}))
    box.position.y=0.36
    g.add(box)
    return {mesh:g,radius:0.55,height:0.72}
  }
  if(kind==='lamp'){
    const pole=new T.Mesh(new T.CylinderGeometry(0.08,0.12,5.2,7),new T.MeshStandardMaterial({color:0x394147,metalness:0.75,roughness:0.42}))
    pole.position.y=2.6
    const arm=new T.Mesh(new T.BoxGeometry(1.4,0.09,0.09),new T.MeshStandardMaterial({color:0x394147,metalness:0.75,roughness:0.42}))
    arm.position.set(0.65,5.15,0)
    const bulb=new T.Mesh(new T.SphereGeometry(0.16,8,8),new T.MeshBasicMaterial({color:0xffe4aa}))
    bulb.position.set(1.25,5.02,0)
    g.add(pole,arm,bulb)
    return {mesh:g,radius:0.42,height:5.3}
  }
  // fence section
  const fMat=new T.MeshStandardMaterial({color:0x8a755b,roughness:0.88})
  const rail=new T.Mesh(new T.BoxGeometry(2.2,0.12,0.08),fMat)
  rail.position.y=0.72
  const rail2=rail.clone();rail2.position.y=0.38
  const p1=new T.Mesh(new T.BoxGeometry(0.12,0.92,0.12),fMat);p1.position.set(-0.98,0.46,0)
  const p2=p1.clone();p2.position.x=0.98
  g.add(rail,rail2,p1,p2)
  return {mesh:g,radius:1.15,height:0.95}
}

export function createDestructibles(scene,world,onPropHit){
  const rng=rand(449912)
  const props=[]

  function addProp(kind,x,z,yaw=0){
    const spec=PROP_KINDS[kind]
    if(!spec)return
    const {mesh,radius,height}=makePropMesh(kind)
    const y=world.floor(x,z)
    mesh.position.set(x,y,z)
    mesh.rotation.y=yaw
    mesh.castShadow=false
    scene.add(mesh)
    props.push({
      kind,mesh,radius,height,spec,
      ox:x,oy:y,oz:z,oyaw:yaw,
      x,y,z,yaw,
      vx:0,vy:0,vz:0,rx:0,ry:0,rz:0,
      broken:false,settled:false,bounces:0
    })
  }

  // Place realistic clusters along the main highway shoulders & Kasumi Valley
  for(let z=960;z>=-1220;z-=95){
    const cx=bend(z)
    const hw=mainWidth(z)+1.35
    const side=rng()<0.5?-1:1
    const r=rng()
    if(r<0.24)addProp('sign',cx+side*(hw+0.6),z,side<0?0:PI)
    else if(r<0.44){
      addProp('cone',cx+side*hw,z-2)
      addProp('cone',cx+side*hw,z)
      addProp('cone',cx+side*hw,z+2)
    }else if(r<0.62)addProp('barrier',cx+side*(hw+0.4),z,side<0?PI/2:-PI/2)
    else if(r<0.78)addProp('bin',cx+side*(hw+0.9),z,rng()*PI)
    else if(r<0.90)addProp('crate',cx+side*(hw+1.1),z,rng()*PI)
    else addProp('fence',cx+side*(hw+1.2),z,PI/2)
  }

  // Roadside streetlights along the scenic Kasumi Valley stretch
  for(let z=860;z>=260;z-=120){
    const cx=bend(z)
    addProp('lamp',cx+mainWidth(z)+1.9,z,PI)
    addProp('lamp',cx-mainWidth(z)-1.9,z-60,0)
  }

  // Construction zones near city entrances & Asahi Pass
  for(const z of [-280,-310,480]){
    const cx=bend(z)
    addProp('barrier',cx+mainWidth(z)+0.8,z,0)
    addProp('cone',cx+mainWidth(z)+0.3,z+2.6)
    addProp('cone',cx+mainWidth(z)+0.3,z-2.6)
  }
  for(let z=520;z>=-200;z-=140){
    const ox=outer(z,1)
    addProp('cone',ox+5.4,z)
    addProp('sign',ox+6.1,z+18,0)
  }

  // Spatial fast-check & update
  function update(dt,car,time=0){
    if(dt<=0)return
    const speed=abs(car.speed)
    const sx=sin(car.yaw),cz=cos(car.yaw)
    const carVx=-sx*car.speed,carVz=-cz*car.speed

    for(let i=0;i<props.length;i++){
      const p=props[i]
      // Check collision with player vehicle
      if(!p.broken&&speed>2.2){
        const dx=p.x-car.x,dz=p.z-car.z
        if(abs(dx)<3.4&&abs(dz)<3.4){
          const d=hypot(dx,dz)
          if(d<p.radius+1.18){
            p.broken=true
            p.settled=false
            const inv=1/max(0.01,d)
            const push=clamp((speed/p.spec.mass)*0.78,4,26)
            p.vx=carVx*0.75+(dx*inv)*push+(Math.random()-0.5)*3
            p.vz=carVz*0.75+(dz*inv)*push+(Math.random()-0.5)*3
            p.vy=clamp(2.2+speed*0.18/p.spec.mass,2,9.5)
            p.rx=(Math.random()-0.5)*9
            p.ry=(Math.random()-0.5)*7
            p.rz=(Math.random()-0.5)*9
            onPropHit?.(p,speed,time)
          }
        }
      }

      // Update airborne / sliding broken props
      if(p.broken&&!p.settled){
        p.vy-=19.5*dt
        p.x+=p.vx*dt
        p.y+=p.vy*dt
        p.z+=p.vz*dt
        p.mesh.position.set(p.x,p.y,p.z)
        p.mesh.rotation.x+=p.rx*dt
        p.mesh.rotation.y+=p.ry*dt
        p.mesh.rotation.z+=p.rz*dt

        const gy=world.floor(p.x,p.z)+0.16
        if(p.y<=gy){
          p.y=gy
          p.mesh.position.y=gy
          if(abs(p.vy)>1.2&&p.bounces<4){
            p.vy=-p.vy*p.spec.restitution
            p.vx*=p.spec.drag;p.vz*=p.spec.drag
            p.rx*=0.6;p.ry*=0.6;p.rz*=0.6
            p.bounces++
          }else{
            p.vy=0
            p.vx*=0.82;p.vz*=0.82
            p.rx*=0.72;p.ry*=0.72;p.rz*=0.72
            if(hypot(p.vx,p.vz)<0.15&&p.bounces>=2)p.settled=true
          }
        }
      }
    }
  }

  function resetAll(){
    for(const p of props){
      p.x=p.ox;p.y=p.oy;p.z=p.oz;p.yaw=p.oyaw
      p.vx=p.vy=p.vz=p.rx=p.ry=p.rz=0
      p.broken=false;p.settled=false;p.bounces=0
      p.mesh.position.set(p.ox,p.oy,p.oz)
      p.mesh.rotation.set(0,p.oyaw,0)
    }
  }

  return {
    update,
    resetAll,
    get count(){return props.length},
    get brokenCount(){let n=0;for(const p of props)if(p.broken)n++;return n}
  }
}
