import * as T from 'three'
import type { AudioFX } from '../core/AudioFX'
import type { SceneManager } from '../core/SceneManager'
import type { SpaceExterior } from '../scene/SpaceExterior'
import type { VoyageUI } from '../ui/VoyageUI'
import type { HiddenAction } from '../core/InteractionManager'

const ambientNames = ['暖琥珀默认','深夜微光','圣诞派对律动']
const low = new T.Vector3(-2.58,.35,-3.45), high = new T.Vector3(2.58,2.9,3.45)
const axes = ['x','y','z'] as const
type Drop = {
  mesh:T.Mesh<T.SphereGeometry,T.MeshPhysicalMaterial>; material:T.MeshPhysicalMaterial;
  velocity:T.Vector3; radius:number; age:number; fade:number; dying:boolean
}

function steamIcon(heart:boolean) {
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64
  const ctx=canvas.getContext('2d')!
  ctx.strokeStyle='#ffe5b1';ctx.fillStyle='#ffe8bf';ctx.shadowColor='#ffd5a4';ctx.shadowBlur=9
  ctx.lineWidth=3.3;ctx.lineCap='round'
  if(heart){
    ctx.beginPath();ctx.moveTo(32,50);ctx.bezierCurveTo(18,39,9,29,15,20)
    ctx.bezierCurveTo(20,10,33,14,32,21);ctx.bezierCurveTo(33,14,46,10,50,20)
    ctx.bezierCurveTo(56,29,46,39,32,50);ctx.stroke()
  }else{
    ctx.translate(32,32)
    for(let i=0;i<6;i++){
      ctx.rotate(Math.PI/3)
      ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,-22);ctx.moveTo(-6,-13);ctx.lineTo(0,-18);ctx.lineTo(6,-13);ctx.stroke()
    }
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace
  return texture
}

export class VoyageExtras {
  ambience=0
  private readonly terminal: T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>
  private readonly terminalCanvas=document.createElement('canvas')
  private readonly objects = new T.Group()
  private readonly drops: Drop[]=[]
  private readonly steam: { sprite:T.Sprite; age:number; x:number;y:number;z:number;life:number }[]=[]
  private readonly position = new T.Vector3()
  private readonly touchHit = new T.Sphere()
  private readonly hitPoint = new T.Vector3()
  private readonly coarse = matchMedia('(pointer: coarse)')
  private terminalOpen=false
  private terminalFade=0
  private redraw=0
  private lastSummary=''
  private wasWeightless=false

  constructor(
    scene: T.Scene, furniture:T.Group,
    private readonly manager:SceneManager,
    private readonly space:SpaceExterior,
    private readonly audio:AudioFX,
    private readonly ui:VoyageUI,
    private readonly weightless:()=>boolean,
    private readonly collected:()=>number,
  ) {
    this.objects.name='CocoaEffects'
    furniture.add(this.objects)
    const shape=new T.SphereGeometry(1,20,14)
    for(let i=0;i<16;i++){
      const material=new T.MeshPhysicalMaterial({
        color:0x512613,roughness:.18,metalness:.06,clearcoat:1,clearcoatRoughness:.11,
        emissive:0x221009,emissiveIntensity:.29,transparent:true,
      })
      const mesh=new T.Mesh(shape,material)
      mesh.name=`CocoaDroplet-${i+1}`;mesh.userData.interactable='cocoa-droplet'
      mesh.visible=false
      this.objects.add(mesh)
      const drop={mesh,material,velocity:new T.Vector3(),radius:0,age:0,fade:0,dying:false}
      const normalRaycast=mesh.raycast.bind(mesh)
      mesh.raycast=(ray,results)=>{
        if(!mesh.visible||drop.dying)return
        if(!this.coarse.matches){normalRaycast(ray,results);return}
        this.touchHit.center.setFromMatrixPosition(mesh.matrixWorld)
        this.touchHit.radius=Math.max(.036,drop.radius*1.37)
        const point=ray.ray.intersectSphere(this.touchHit,this.hitPoint)
        if(!point)return
        const distance=ray.ray.origin.distanceTo(point)
        if(distance>=ray.near&&distance<=ray.far)results.push({object:mesh,point:point.clone(),distance})
      }
      this.drops.push(drop)
    }
    const icons=[steamIcon(false),steamIcon(true)]
    for(let i=0;i<18;i++){
      const sprite=new T.Sprite(new T.SpriteMaterial({map:icons[i%2],transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
      sprite.visible=false
      this.objects.add(sprite)
      this.steam.push({sprite,age:2,x:0,y:0,z:0,life:0})
    }
    this.terminalCanvas.width=768;this.terminalCanvas.height=468
    const map=new T.CanvasTexture(this.terminalCanvas);map.colorSpace=T.SRGBColorSpace
    const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide})
    this.terminal=new T.Mesh(new T.PlaneGeometry(1.74,1.06),mat)
    this.terminal.name='VoyageLogTerminal'
    this.terminal.position.set(0,1.69,3.5)
    this.terminal.rotation.y=Math.PI
    this.terminal.visible=false
    this.terminal.raycast=()=>{}
    scene.add(this.terminal)
  }

  warp() {
    if(this.space.warp()){
      this.ui.announce('曲速跃迁启动')
      this.audio.play('warp')
    }
  }

  activate(kind:HiddenAction,target:T.Object3D) {
    switch(kind){
      case 'warp-lever': this.warp();break
      case 'viewport-window': if(this.space.wish())this.audio.play('wish');break
      case 'cocoa-mug': this.cocoa(target);break
      case 'cocoa-droplet': this.split(target);break
      case 'desk-lamp':
        this.ambience=(this.ambience+1)%ambientNames.length
        this.ui.announce(ambientNames[this.ambience])
        this.audio.play('lamp')
        break
      case 'airlock-door':
        this.terminalOpen=!this.terminalOpen;this.redraw=0
        break
      case 'christmas-card': this.ui.openGreeting();break
      case 'polaroid-photo': this.ui.openPhoto(target.userData.photo,target.userData.caption);break
    }
  }

  reset() {
    this.space.reset()
    this.ambience=0
    this.terminalOpen=false
    this.lastSummary=''
    this.wasWeightless=false
    for(const d of this.drops)if(d.mesh.visible)d.dying=true
    for(const s of this.steam)s.sprite.visible=false
  }

  update(dt:number) {
    const zero=this.weightless()
    if(this.wasWeightless&&!zero)for(const d of this.drops)if(d.mesh.visible)d.dying=true
    this.wasWeightless=zero
    const scan=this.manager.scanning
    this.objects.visible=!scan
    for(const d of this.drops)if(d.mesh.visible)this.updateDrop(d,dt)
    for(const s of this.steam){
      if(!s.sprite.visible)continue
      s.age+=dt
      if(s.age>=s.life){s.sprite.visible=false;continue}
      const p=s.age/s.life
      s.sprite.position.set(s.x+Math.sin(p*5+s.z)*p*.12,s.y+p*.36,s.z+Math.sin(p*4)*p*.14)
      s.sprite.scale.setScalar(.047+p*.065)
      s.sprite.material.opacity=.82*Math.sin(Math.PI*p)
      s.sprite.material.rotation=p*1.3
    }
    this.terminalFade=T.MathUtils.damp(this.terminalFade,!scan&&this.terminalOpen?1:0,7,dt)
    this.terminal.visible=!scan&&this.terminalFade>.012
    if(!this.terminal.visible)return
    const camera=this.manager.camera
    const depth=Math.max(.52,Math.abs(camera.position.z-this.terminal.position.z))
    const screenWidth=2*depth*Math.tan(T.MathUtils.degToRad(camera.fov*.5))*camera.aspect
    const fit=camera.aspect<.8?T.MathUtils.clamp(screenWidth*.86/1.74,.31,1):1
    this.terminal.scale.set(fit*(.93+.07*this.terminalFade),fit*Math.max(.025,this.terminalFade),1)
    this.terminal.material.opacity=this.terminalFade*.95
    this.redraw-=dt
    const summary=`${this.space.region}|${zero}|${this.collected()}`
    if(this.redraw<=0||summary!==this.lastSummary){
      this.lastSummary=summary
      this.redraw=1
      this.drawLog(zero)
    }
  }

  private cocoa(target:T.Object3D) {
    this.audio.play('cocoa')
    const p=target.localToWorld(this.position.set(0,.124,0))
    if(this.weightless()){
      for(let i=0;i<4;i++){
        const a=i*Math.PI*.5
        this.spawn(p.clone().add(new T.Vector3(Math.cos(a)*.044,i*.026,Math.sin(a)*.044)),.032+i*.006,
          new T.Vector3(Math.cos(a)*.19,.19+i*.073,Math.sin(a)*.15))
      }
      return
    }
    for(let i=0;i<6;i++){
      const entry=this.steam.find(s=>!s.sprite.visible)
      if(!entry)break
      Object.assign(entry,{age:0,x:p.x+(i%3-1)*.032,y:p.y+i*.027,z:p.z+(Math.random()-.5)*.08,life:.9+i*.14})
      entry.sprite.material.opacity=0
      entry.sprite.visible=true
    }
  }

  private spawn(p:T.Vector3,radius:number,velocity:T.Vector3) {
    const d=this.drops.find(d=>!d.mesh.visible)
    if(!d)return
    d.mesh.position.copy(p)
    d.mesh.scale.setScalar(radius)
    d.velocity.copy(velocity);d.age=0;d.radius=radius;d.fade=0;d.dying=false
    d.material.opacity=0
    d.mesh.visible=true
  }

  private split(target:T.Object3D) {
    const drop=this.drops.find(d=>d.mesh===target&&d.mesh.visible&&!d.dying)
    if(!drop||!this.weightless())return
    this.audio.play('droplet')
    if(!this.drops.some(d=>!d.mesh.visible))return
    const radius=drop.radius*.79,p=drop.mesh.position.clone(), velocity=drop.velocity.clone()
    drop.mesh.visible=false
    for(const direction of [-1,1]){
      this.spawn(p.clone().add(new T.Vector3(direction*radius*.9,.012,0)),radius,
        velocity.clone().add(new T.Vector3(direction*.16,.05,direction*.046)))
    }
  }

  private updateDrop(d:Drop,dt:number) {
    d.age+=dt
    d.fade=T.MathUtils.damp(d.fade,d.dying?0:1,d.dying?8:11,dt)
    if(d.dying&&d.fade<.015){d.mesh.visible=false;return}
    d.mesh.position.addScaledVector(d.velocity,dt)
    d.velocity.multiplyScalar(Math.exp(-dt*.037))
    for(const axis of axes){
      const p=d.mesh.position[axis],min=low[axis]+d.radius,max=high[axis]-d.radius
      if(p<min||p>max){
        d.mesh.position[axis]=T.MathUtils.clamp(p,min,max)
        d.velocity[axis]=p<min?Math.abs(d.velocity[axis])*.82:-Math.abs(d.velocity[axis])*.82
      }
    }
    const wobble=.17*Math.sin(d.age*5.3)
    const r=d.radius*Math.max(.15,Math.sqrt(d.fade))
    d.mesh.scale.set(r*(1+wobble),r*(1-wobble*.8),r*(1-wobble*.42))
    d.mesh.rotation.z+=dt*.57
    d.material.opacity=d.fade*.96
  }

  private drawLog(zero:boolean) {
    const ctx=this.terminalCanvas.getContext('2d')!
    ctx.clearRect(0,0,768,468)
    const glass=ctx.createLinearGradient(0,0,768,468)
    glass.addColorStop(0,'rgba(8,29,47,.96)');glass.addColorStop(1,'rgba(15,57,65,.86)')
    ctx.fillStyle=glass;ctx.fillRect(8,8,752,452)
    ctx.strokeStyle='#79e5dc';ctx.lineWidth=3;ctx.strokeRect(9,9,750,450)
    for(let i=0;i<25;i++){
      ctx.fillStyle=i%5?'#8ff4dc0b':'#8ff4dc21';ctx.fillRect(22,18+i*17,721,1)
    }
    ctx.fillStyle='#eec788';ctx.font='bold 52px "Segoe UI",sans-serif';ctx.fillText('ORION-XMAS',41,85)
    ctx.fillStyle='#82fee8';ctx.font='bold 26px "Microsoft YaHei", sans-serif';ctx.fillText('航行日志   /   '+this.space.region,42,136)
    ctx.strokeStyle='#8ff4dc66';ctx.beginPath();ctx.moveTo(43,162);ctx.lineTo(727,162);ctx.stroke()
    ctx.fillStyle='#dbfff8';ctx.font='26px "Microsoft YaHei", sans-serif'
    ctx.fillText('舱温  22.4 °C     气压  101.3 kPa',44,218)
    ctx.fillText('重力  '+(zero?'0.00 G 失重':'1.00 G'),44,266)
    ctx.fillText('盲盒手办：'+this.collected()+' / 4',44,314)
    const now=new Date()
    let christmas=new Date(now.getFullYear(),11,25)
    if(now>=christmas)christmas=new Date(now.getFullYear()+1,11,25)
    const remain=Math.max(0,Math.floor((christmas.getTime()-now.getTime())/1000))
    const countdown=`${Math.floor(remain/86400)} 天  ${Math.floor(remain/3600)%24} 时  ${Math.floor(remain/60)%60} 分  ${remain%60} 秒`
    ctx.fillStyle='#ffdb9d';ctx.font='bold 28px "Microsoft YaHei", sans-serif';ctx.fillText('圣诞倒计时   '+countdown,44,404)
    this.terminal.material.map!.needsUpdate=true
  }
}
