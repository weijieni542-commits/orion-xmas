import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const titanium = new T.MeshStandardMaterial({color:0x292e38,metalness:.7,roughness:.34})
const brass = new T.MeshStandardMaterial({color:0xd2a16b,metalness:.73,roughness:.32})
const amber = new T.MeshStandardMaterial({color:0xffac53,emissive:0xff8728,emissiveIntensity:1.2})

function block(parent:T.Object3D,material:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,bevel=.015) {
  const mesh=new T.Mesh(new RoundedBoxGeometry(w,h,d,2,bevel),material)
  mesh.position.set(x,y,z)
  parent.add(mesh)
  return mesh
}

export function buildWarpConsole(parent:T.Group) {
  const console=new T.Group()
  console.name='WarpConsole'
  console.userData.interactable='warp-lever'
  console.position.set(0,.32,-3.69)
  parent.add(console)
  block(console,brass,.68,.035,.33,0,-.063,-.01,.017)
  block(console,titanium,.65,.135,.31,0,.002,-.01,.047)
  const display=new T.Group()
  display.rotation.x=35*Math.PI/180
  display.position.set(0,.094,.094)
  console.add(display)
  block(display,brass,.395,.021,.145,0,0,0)
  block(display,titanium,.376,.015,.13,0,.008,0)
  const canvas=document.createElement('canvas')
  canvas.width=512;canvas.height=170
  const ctx=canvas.getContext('2d')!
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const screen=new T.Mesh(new T.PlaneGeometry(.358,.119),new T.MeshBasicMaterial({map}))
  screen.rotation.x=-Math.PI/2
  screen.position.y=.017
  display.add(screen)

  const rail=(x:number,t:number)=>new T.Vector3(x,.111+.095*Math.sin(t*1.52),.060-.225*t)
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)block(console,amber,.007,.006,.065,side*.293,.064,.08-i*.071,.003)
    const curve=new T.CatmullRomCurve3(Array.from({length:9},(_,i)=>rail(side*.123,i/8)))
    console.add(new T.Mesh(new T.TubeGeometry(curve,24,.011,8),brass))
    block(console,brass,.057,.064,.055,side*.123,.135,-.163)
  }
  const carriage=new T.Group()
  carriage.name='WarpCrystalCarriage'
  console.add(carriage)
  block(carriage,brass,.266,.024,.039,0,0,0)
  const energy=new T.MeshPhysicalMaterial({color:0x61ffe5,metalness:.24,roughness:.19,clearcoat:1,emissive:0x1dbbb3})
  const crystal=new T.Mesh(new T.OctahedronGeometry(.068),energy)
  crystal.scale.set(1.65,.73,.72)
  crystal.position.y=.055
  carriage.add(crystal)
  const sectors=['EARTH-MOON','SATURN RINGS','ROSETTE NEBULA']
  let last=-Infinity
  let previous=-1
  return (time:number,warp:number,sector:number)=>{
    carriage.position.copy(rail(0,warp))
    energy.emissiveIntensity=.68+.18*Math.sin(time*3)+warp*3
    if(sector===previous&&time-last<.055)return
    last=time;previous=sector
    const wash=ctx.createLinearGradient(0,0,0,170)
    wash.addColorStop(0,'#102e50');wash.addColorStop(1,'#041223')
    ctx.fillStyle=wash;ctx.fillRect(0,0,512,170)
    ctx.strokeStyle='#40869a';ctx.strokeRect(8,8,496,154)
    ctx.fillStyle='#f1cf98';ctx.font='600 18px monospace'
    ctx.fillText('ORION  /  NAVIGATION',24,37)
    ctx.fillStyle='#a4f5eb';ctx.font='bold 22px monospace'
    ctx.fillText('SECTOR 0'+(sector+1)+' ·',24,77)
    ctx.fillText(sectors[sector],24,111)
    ctx.fillStyle='#357882';ctx.fillRect(24,132,235,8)
    ctx.fillStyle='#9af5dc';ctx.fillRect(24,132,34+201*warp,8)
    ctx.save();ctx.translate(414,85);ctx.rotate(time*.48)
    for(const a of [0,Math.PI/3,-Math.PI/3]){
      ctx.strokeStyle='#57c8d8';ctx.beginPath();ctx.ellipse(0,0,66,28,a,0,Math.PI*2);ctx.stroke()
    }
    ctx.fillStyle='#ffca8a';ctx.beginPath();ctx.arc(0,0,10,0,Math.PI*2);ctx.fill()
    ctx.fillStyle='#ddffff';ctx.beginPath();ctx.arc(65,7,4,0,Math.PI*2);ctx.fill()
    ctx.restore()
    map.needsUpdate=true
  }
}

export function buildPrivacyWindow(parent:T.Group) {
  const root=new T.Group()
  root.name='ViewportPrivacySystem'
  parent.add(root)
  const panel=new T.Group()
  panel.name='BedsidePrivacySwitch'
  panel.userData.interactable='privacy-switch'
  panel.position.set(2.82,1.18,.45)
  panel.rotation.y=-Math.PI/2
  root.add(panel)
  block(panel,brass,.29,.202,.04,0,0,0)
  block(panel,titanium,.26,.174,.049,0,0,.022)
  const status=amber.clone()
  block(panel,status,.134,.037,.013,0,.028,.051,.006)
  for(const x of [-.061,0,.061])block(panel,brass,.018,.012,.012,x,-.041,.052,.003)
  const armor=new T.Group(),cloth=new T.Group()
  armor.name='ViewportBlastShutters';cloth.name='ViewportVelvetCurtains'
  root.add(armor,cloth)
  const velvet=new T.MeshStandardMaterial({color:0xffffff,roughness:.91,vertexColors:true,side:T.DoubleSide})
  const wine=new T.Color(0x641d33), piping=new T.Color(0xcda578)
  const latches:T.Mesh[]=[]
  for(const side of [-1,1]){
    const plate=new T.Group(),drape=new T.Group()
    plate.position.set(side*2.77,0,-3.94)
    drape.position.set(side*2.77,0,-3.78)
    armor.add(plate);cloth.add(drape)
    const shape=new T.Shape()
    shape.moveTo(0,.19);shape.lineTo(-side*2.78,.19);shape.lineTo(-side*2.78,3.19)
    shape.lineTo(-side*.38,3.19);shape.lineTo(0,2.68);shape.lineTo(0,.66);shape.lineTo(-side*.36,.19)
    plate.add(new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.054,bevelEnabled:false}),titanium))
    for(const y of [.48,1.04,2.35,2.85]){
      block(plate,brass,2.36,.036,.029,-side*1.42,y,.06,.008)
      block(plate,titanium,2.24,.125,.033,-side*1.45,y+.086,.06)
    }
    block(plate,brass,.32,.27,.047,-side*2.59,1.61,.063,.034)
    latches.push(block(plate,amber,.07,.035,.042,-side*2.63,1.61,.093,.008))
    const folds=new T.PlaneGeometry(1,1,96,22)
    const p=folds.attributes.position
    const colors:number[]=[]
    for(let i=0;i<p.count;i++){
      const u=p.getX(i)+.5, v=p.getY(i)+.5
      p.setXYZ(i,-side*2.777*u,.22+v*2.94+.023*Math.sin(u*72)*(1-v),
        .028*Math.cos(u*76+v*.38)+.010*Math.sin(u*152))
      const tint=u>.978||v<.035?piping:wine
      colors.push(tint.r,tint.g,tint.b)
    }
    folds.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    folds.computeVertexNormals()
    drape.add(new T.Mesh(folds,velvet))
  }
  return (shutter:number,curtain:number,closed:boolean)=>{
    armor.visible=shutter>.001
    cloth.visible=curtain>.001
    for(const part of armor.children)part.scale.x=Math.max(.001,shutter)
    for(const part of cloth.children)part.scale.x=Math.max(.001,curtain)
    for(const latch of latches)latch.visible=shutter>.98
    status.emissiveIntensity=closed?1.5:.44
  }
}
