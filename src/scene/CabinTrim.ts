import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { firSprig, seededRandom, warmFairyLights } from './FirSprig'

const walnut = new T.MeshStandardMaterial({color:0x38241b,roughness:.42,metalness:.08})
const graphite = new T.MeshStandardMaterial({color:0x292732,roughness:.53,metalness:.36})
const brass = new T.MeshStandardMaterial({color:0xa57542,metalness:.72,roughness:.33})
const berry = new T.MeshStandardMaterial({color:0x7c192d,roughness:.88})
const wool = new T.MeshStandardMaterial({color:0xf2dcb0,roughness:.86})

function box(parent:T.Object3D, material:T.Material, size:number[], at:number[], rounding=.012) {
  const m=new T.Mesh(new RoundedBoxGeometry(size[0],size[1],size[2],2,rounding),material)
  m.position.set(at[0],at[1],at[2])
  m.receiveShadow=true
  parent.add(m)
  return m
}

function storage(parent:T.Group) {
  const light = new T.MeshStandardMaterial({color:0xffa44d,emissive:0xff9a42,emissiveIntensity:.93})
  const back = new T.MeshStandardMaterial({color:0x171521,metalness:.21,roughness:.71})
  for (const side of [-1,1]) for (const z of [-2.81,-.89,1.10,2.97]) {
    const module = new T.Group()
    module.position.set(side*2.77,1.87+(z>2.6?.09:z<-.5?-.04:.035),z)
    module.scale.set(1,z< -2.2 ? .94 : z>2.8 ? .87 : 1,1)
    module.rotation.y=-side*Math.PI/2
    module.name='ModularWalnutLocker'
    parent.add(module)
    box(module,graphite,[1.58,.78,.11],[0,0,0],.024)
    for(const x of [-.48,.24]) {
      box(module,back,[.59,.61,.06],[x,0,.065])
      for(const y of [-.17,.11]){
        box(module,walnut,[.515,.20,.036],[x,y,.10])
        box(module,brass,[.115,.017,.022],[x+.085,y+.007,.124],.004)
      }
    }
    box(module,light,[.014,.46,.012],[.64,.02,.114],.004)
    const lamp=new T.PointLight(0xffa254,.96,1.34)
    lamp.position.set(.56,-.12,.21);module.add(lamp)
  }
}

function stocking(parent:T.Group,z:number,slant:number) {
  const shape=new T.Shape()
  shape.moveTo(-.10,.16);shape.lineTo(.10,.16)
  shape.bezierCurveTo(.09,.017,.065,-.12,.101,-.163)
  shape.bezierCurveTo(.20,-.171,.235,-.202,.209,-.274)
  shape.bezierCurveTo(.18,-.349,.067,-.342,-.04,-.30)
  shape.bezierCurveTo(-.134,-.258,-.114,-.205,-.118,-.135)
  shape.lineTo(-.10,.16)
  const sock=new T.Group()
  sock.position.set(2.675,1.91,z);sock.rotation.y=-Math.PI/2;sock.rotateZ(slant)
  sock.name='VelvetChristmasStocking';parent.add(sock)
  const body=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.031,bevelThickness:.019,bevelSize:.019,bevelSegments:3,curveSegments:16}),berry)
  sock.add(body)
  box(sock,wool,[.245,.102,.080],[0,.13,.031],.031)
  for(let i=0;i<12;i++){
    const tuft=new T.Mesh(new T.SphereGeometry(.022,6,5),wool)
    tuft.position.set(-.106+i*.019,.084+Math.sin(i*1.3)*.005,.071)
    sock.add(tuft)
  }
  const thread=new T.MeshBasicMaterial({color:0xdca76a})
  for(let arm=0;arm<3;arm++) {
    const line=box(sock,thread,[.053,.005,.004],[-.016,-.043,.058],.002)
    line.rotation.z=arm*Math.PI/3
  }
}

function garland(parent:T.Group,points:T.Vector3[],seed:number) {
  const random=seededRandom(seed)
  const curve=new T.CatmullRomCurve3(points)
  parent.add(new T.Mesh(new T.TubeGeometry(curve,45,.016,6),walnut))
  const count=points.length>3?118:66
  const greenery=new T.InstancedMesh(firSprig(),new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.89,emissive:0x172b20,emissiveIntensity:.20,
  }),count)
  const pose=new T.Object3D(), center=new T.Vector3(), color=new T.Color()
  const bulbs:T.Vector3[]=[]
  for(let i=0;i<count;i++){
    const t=i/(count-1)
    curve.getPointAt(t,center)
    pose.position.copy(center)
    pose.rotation.set((random()-.35)*1.9,random()*Math.PI*2,(random()-.5)*.68)
    pose.scale.setScalar(.102+random()*.105)
    pose.updateMatrix()
    greenery.setMatrixAt(i,pose.matrix)
    greenery.setColorAt(i,color.setHSL(.32+random()*.11,.28+random()*.24,.25+random()*.31))
    if(i%4===0)bulbs.push(center.clone().add(new T.Vector3(-.062+random()*.052,-.057-random()*.03,.026+random()*.056)))
    if(i%14===0){
      const fruit=new T.Mesh(new T.SphereGeometry(.018,9,6),berry)
      fruit.position.copy(center).add(new T.Vector3(-.06,-.06,.03));parent.add(fruit)
    }
  }
  greenery.computeBoundingSphere()
  parent.add(greenery)
  const lamps=warmFairyLights(bulbs,seed);parent.add(lamps)
  return lamps
}

function candles(parent:T.Group) {
  const glass = new T.MeshPhysicalMaterial({color:0xc6854c,metalness:0,roughness:.13,transparent:true,opacity:.32,side:T.DoubleSide,depthWrite:false})
  const wax=new T.MeshStandardMaterial({color:0xe0a771,roughness:.67,emissive:0xe67a22,emissiveIntensity:.19})
  const embers:{ flame:T.Mesh<T.SphereGeometry,T.MeshStandardMaterial>; source:T.PointLight }[]=[]
  const flameShape=new T.SphereGeometry(1,12,10)
  for(const [x,z,h] of [[-2.42,-1.75,.23],[-2.29,-1.54,.15],[-2.51,-1.57,.32]]){
    const base = new T.Group();base.position.set(x,.008,z);base.name='CandleLantern';parent.add(base)
    const cylinder=new T.Mesh(new T.CylinderGeometry(.069,.073,.028,24),brass)
    cylinder.position.y=.015;base.add(cylinder)
    const sleeve=new T.Mesh(new T.CylinderGeometry(.057,.065,h,26,1,true),glass)
    sleeve.position.y=h*.5+.027;base.add(sleeve)
    const ring=new T.Mesh(new T.TorusGeometry(.056,.0033,6,28),brass)
    ring.rotation.x=Math.PI/2;ring.position.y=h+.026;base.add(ring)
    const candle=new T.Mesh(new T.CylinderGeometry(.042,.041,h*.59,22),wax)
    candle.position.y=h*.31+.025;base.add(candle)
    const flame=new T.Mesh(flameShape,new T.MeshStandardMaterial({color:0xffdf9b,emissive:0xff8d30,emissiveIntensity:3.9}))
    flame.scale.set(.012,.027,.011);flame.position.y=h*.62+.052;base.add(flame)
    const source=new T.PointLight(0xffa763,.30,1.08)
    source.position.set(0,flame.position.y,0);base.add(source)
    embers.push({flame,source})
  }
  return embers
}

export function decorateCabin(parent:T.Group) {
  const trim=new T.Group()
  trim.name='CabinChristmasTrim'
  parent.add(trim)
  storage(trim)
  for(const [z,tilt] of [[-.12,-.14],[.51,.09],[1.12,-.04]])stocking(trim,z,tilt)
  const bedside=garland(trim,[
    new T.Vector3(2.70,2.53,-.48),new T.Vector3(2.68,2.37,.02),
    new T.Vector3(2.69,2.42,.59),new T.Vector3(2.69,2.35,1.16),new T.Vector3(2.70,2.50,1.62),
  ],161)
  const window=garland(trim,[
    new T.Vector3(.79,.32,-3.81),new T.Vector3(1.25,.30,-3.81),new T.Vector3(1.84,.39,-3.80),
  ],311)
  const embers=candles(trim)
  return (t:number)=>{
    bedside.material.uniforms.time.value=t
    window.material.uniforms.time.value=t
    embers.forEach(({flame,source},i)=>{
      const f=.86+.10*Math.sin(t*8.3+i*3.9)+.05*Math.sin(t*15.1-i)
      flame.scale.y=.031*f
      flame.rotation.z=Math.sin(t*6.9+i)*.16
      flame.material.emissiveIntensity=2.45*f
      source.intensity=(i===2?.60:.26)*f
    })
  }
}

export function deskStillLife(desk:T.Group) {
  const display=document.createElement('canvas');display.width=256;display.height=96
  const texture=new T.CanvasTexture(display);texture.colorSpace=T.SRGBColorSpace
  const clock=new T.Group()
  clock.position.set(-.28,.895,.64);clock.rotation.y=Math.PI/2
  desk.add(clock)
  clock.name='DeskDigitalClock'
  box(clock,graphite,[.22,.087,.083],[0,.044,0])
  const screen=new T.Mesh(new T.PlaneGeometry(.19,.061),new T.MeshBasicMaterial({map:texture}))
  screen.position.set(0,.050,.044);clock.add(screen)
  const plate=new T.Mesh(new T.CylinderGeometry(.10,.063,.014,32),wool)
  plate.position.set(.28,.904,.51);desk.add(plate)
  const ginger=new T.MeshStandardMaterial({color:0xa66437,roughness:.81})
  for(const [x,z,angle] of [[.254,.505,.16],[.304,.542,-.46],[.304,.474,-.23]]) {
    const cookie=new T.Mesh(new T.CylinderGeometry(.039,.035,.020,13),ginger)
    cookie.position.set(x,.923,z);cookie.rotation.y=angle;desk.add(cookie)
    for(let i=0;i<5;i++) {
      const chip=new T.Mesh(new T.SphereGeometry(.0048,7,5),walnut)
      chip.position.set(x+Math.sin(i*4.3)*.023,.935,z+Math.cos(i*4.3)*.022);desk.add(chip)
    }
  }
  const ctx=display.getContext('2d')!
  const format=new Intl.DateTimeFormat('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
  let previous=''
  return ()=>{
    const now=format.format(Date.now())
    if(previous===now)return
    previous=now
    ctx.fillStyle='#18151b';ctx.fillRect(0,0,256,96)
    ctx.textAlign='center';ctx.font='bold 55px Consolas';ctx.fillStyle='#ffd285'
    ctx.shadowColor='#ff8a2a';ctx.shadowBlur=8;ctx.fillText(now,128,64)
    texture.needsUpdate=true
  }
}
