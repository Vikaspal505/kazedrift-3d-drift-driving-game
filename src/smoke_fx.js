import * as T from 'three'
import {PI,sin,cos,abs,clamp} from './atlas.js'

// Soft irregular organic cloud CanvasTexture (multi-puff billow with internal shading)
export function makeCloudTexture(seed=1){
  const c=document.createElement('canvas')
  c.width=c.height=128
  const g=c.getContext('2d')
  g.clearRect(0,0,128,128)
  // Several overlapping off-center radial lobes -> soft organic non-square silhouette
  const lobes=[
    [64,62,48,0.42],
    [48,54,34,0.32],
    [80,58,36,0.30],
    [56,74,36,0.28],
    [74,72,32,0.26],
    [60,46,28,0.24]
  ]
  for(let i=0;i<lobes.length;i++){
    const [lx,ly,lr,la]=lobes[i]
    const ox=Math.sin(seed*3.1+i*2.2)*5
    const oy=Math.cos(seed*2.7+i*1.9)*5
    const gr=g.createRadialGradient(lx+ox,ly+oy-lr*0.18,lr*0.08,lx+ox,ly+oy,lr)
    // Subtle sunlit top-to-bottom shading
    gr.addColorStop(0,`rgba(255,255,255,${la})`)
    gr.addColorStop(0.45,`rgba(232,238,242,${la*0.65})`)
    gr.addColorStop(0.78,`rgba(195,204,210,${la*0.18})`)
    gr.addColorStop(1,'rgba(180,190,198,0)')
    g.fillStyle=gr
    g.beginPath()
    g.arc(lx+ox,ly+oy,lr,0,PI*2)
    g.fill()
  }
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

// Soft round radial glow CanvasTexture (eliminates square sparks & bokeh orbs)
export function makeSoftDotTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const g=c.getContext('2d')
  const gr=g.createRadialGradient(32,32,1,32,32,30)
  gr.addColorStop(0,'rgba(255,255,255,1)')
  gr.addColorStop(0.28,'rgba(255,244,215,0.85)')
  gr.addColorStop(0.62,'rgba(255,220,165,0.28)')
  gr.addColorStop(1,'rgba(255,200,130,0)')
  g.fillStyle=gr
  g.fillRect(0,0,64,64)
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

// Angled diamond/shard texture for glass fragments & paint chips
export function makeShardTexture(){
  const c=document.createElement('canvas')
  c.width=c.height=64
  const g=c.getContext('2d')
  g.clearRect(0,0,64,64)
  g.fillStyle='rgba(255,255,255,0.95)'
  g.beginPath()
  g.moveTo(32,8)
  g.lineTo(52,28)
  g.lineTo(38,56)
  g.lineTo(14,38)
  g.closePath()
  g.fill()
  const tex=new T.CanvasTexture(c)
  tex.colorSpace=T.SRGBColorSpace
  return tex
}

// Dynamic environmental wind system shared by engine smoke, tyre smoke & crash dust
export function createWindSystem(){
  let angle=0.65
  let targetAngle=0.65
  let strength=1.4
  let shiftTimer=0
  function update(dt,skyWind=0.6){
    shiftTimer+=dt
    if(shiftTimer>6){
      shiftTimer=0
      targetAngle+=(Math.random()-0.5)*0.9
    }
    angle+=(targetAngle-angle)*clamp(dt*0.35,0,1)
    const targetStrength=0.8+skyWind*2.8
    strength+=(targetStrength-strength)*clamp(dt*0.5,0,1)
  }
  return {
    update,
    get x(){return cos(angle)*strength},
    get z(){return sin(angle)*strength},
    get strength(){return strength},
    get angle(){return angle}
  }
}

// Pooled billboard sprite smoke emitter with wind, turbulence, momentum, expansion & fade
export function createSmokePool(scene,maxSprites=96){
  const textures=[makeCloudTexture(1),makeCloudTexture(2),makeCloudTexture(3)]
  const items=[]
  for(let i=0;i<maxSprites;i++){
    const mat=new T.SpriteMaterial({
      map:textures[i%textures.length],
      color:0xd8dfe4,
      transparent:true,
      opacity:0,
      depthWrite:false
    })
    const sp=new T.Sprite(mat)
    sp.visible=false
    sp.frustumCulled=false
    scene.add(sp)
    items.push({
      sp,mat,active:false,
      vx:0,vy:0,vz:0,
      age:0,life:1,
      size0:0.4,size1:2.4,
      maxOpacity:0.45,
      rot:0,spin:0,
      windMult:1,turb:1,phase:0,drag:1.4
    })
  }
  let cursor=0

  /**
   * Emit one organic soft smoke cloud puff into world space.
   * Inherits optional vehicle velocity so smoke trails & continues moving on sudden stops!
   */
  function emit(opts){
    const p=items[cursor]
    cursor=(cursor+1)%maxSprites
    p.active=true
    p.age=0
    p.life=opts.life??(1.6+Math.random()*1.1)
    p.size0=opts.size0??0.42
    p.size1=opts.size1??(2.2+Math.random()*1.4)
    p.maxOpacity=opts.opacity??0.38
    p.rot=Math.random()*PI*2
    p.spin=(Math.random()-0.5)*(opts.spin??1.1)
    p.windMult=0.65+Math.random()*0.75
    p.turb=opts.turb??0.7
    p.phase=Math.random()*PI*2
    p.drag=opts.drag??1.35

    p.vx=(opts.vx??0)+(Math.random()-0.5)*(opts.spread??0.9)
    p.vy=(opts.vy??1.35)+Math.random()*(opts.riseVar??0.9)
    p.vz=(opts.vz??0)+(Math.random()-0.5)*(opts.spread??0.9)

    p.mat.color.setHex(opts.color??0xd8dfe4)
    p.mat.rotation=p.rot
    p.mat.opacity=0
    p.sp.position.set(
      opts.x+(Math.random()-0.5)*0.22,
      opts.y+(Math.random()-0.5)*0.12,
      opts.z+(Math.random()-0.5)*0.22
    )
    p.sp.scale.set(p.size0,p.size0,1)
    p.sp.visible=true
  }

  function update(dt,time,wind,carSpeed=0){
    if(dt<=0)return
    const wx=wind?wind.x:0.8
    const wz=wind?wind.z:0.4
    const fastFactor=clamp(abs(carSpeed)/45,0,1)

    for(let i=0;i<maxSprites;i++){
      const p=items[i]
      if(!p.active)continue
      p.age+=dt
      if(p.age>=p.life){
        p.active=false
        p.sp.visible=false
        p.mat.opacity=0
        continue
      }
      const t=p.age/p.life
      // Smooth aerodynamic drag + gradual wind takeover
      const d=Math.exp(-p.drag*dt)
      p.vx=p.vx*d+wx*p.windMult*dt*0.75
      p.vz=p.vz*d+wz*p.windMult*dt*0.75
      // Swirling turbulence curl
      p.vx+=Math.sin(time*2.2+p.phase+p.age*3.1)*p.turb*dt
      p.vz+=Math.cos(time*1.9+p.phase+p.age*2.7)*p.turb*dt
      // Buoyancy rises faster when calm, disperses flatter when windy/fast
      p.vy*=Math.exp(-0.42*dt)
      p.sp.position.x+=p.vx*dt
      p.sp.position.y+=p.vy*dt
      p.sp.position.z+=p.vz*dt

      // Gradual expansion (slightly wider/stretched in high-speed airflow)
      const sz=p.size0+(p.size1-p.size0)*Math.pow(t,0.72)
      const stretch=1+fastFactor*0.28*(1-t)
      p.sp.scale.set(sz*stretch,sz*(0.92+t*0.18),1)

      // Independent rotation
      p.rot+=p.spin*dt
      p.mat.rotation=p.rot

      // Smooth fade-in -> soft hold -> smooth fade-out (never pops or clips)
      const fadeIn=clamp(t/0.14,0,1)
      const fadeOut=Math.pow(1-t,1.35)
      p.mat.opacity=p.maxOpacity*fadeIn*fadeOut
    }
  }

  function clear(){
    for(const p of items){
      p.active=false
      p.sp.visible=false
      p.mat.opacity=0
    }
  }

  return {emit,update,clear,get activeCount(){let n=0;for(const p of items)if(p.active)n++;return n}}
}
