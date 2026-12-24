import { GreetingCard } from './GreetingCard'
import { decorateCabin, deskStillLife } from './CabinTrim'
import { buildMusicCorner } from './Gramophone'
import { firSprig, seededRandom, warmFairyLights } from './FirSprig'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const mat = (color: number, roughness = 0.55, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })
const lightMat = (color: number, intensity = 2.3) =>
  new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity })
const wood = mat(0x664230, 0.44)
const metal = mat(0x303945, 0.36, 0.55)
const gold = mat(0xeaae55, 0.26, 0.62)
const ivory = mat(0xe4ceaf, 0.86)
const cranberry = mat(0x841f36, 0.84)

function group(parent: T.Group, name: string, x = 0, y = 0, z = 0, interactable?: string) {
  const object = new T.Group()
  object.name = name
  object.position.set(x, y, z)
  if (interactable) object.userData.interactable = interactable
  parent.add(object)
  return object
}

function mesh<M extends T.Material>(parent: T.Group, geometry: T.BufferGeometry, material: M, x: number, y: number, z: number) {
  const object = new T.Mesh(geometry, material)
  object.position.set(x, y, z)
  object.receiveShadow = true
  parent.add(object)
  return object
}

function box(parent: T.Group, material: T.Material, w: number, h: number, l: number,
  x: number, y: number, z: number, radius = 0.025) {
  return mesh(parent, new RoundedBoxGeometry(w, h, l, 2, radius), material, x, y, z)
}

function tube(parent: T.Group, points: T.Vector3[], radius: number, material: T.Material) {
  return mesh(parent, new T.TubeGeometry(new T.CatmullRomCurve3(points), points.length * 2, radius, 6), material, 0, 0, 0)
}

function surface(width: number, height: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  paint(canvas.getContext('2d')!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function print(parent: T.Group, name: string, map: T.Texture, w: number, l: number, x: number, y: number, z: number) {
  const paper = mesh(parent, new T.PlaneGeometry(w, l), new T.MeshStandardMaterial({ map, roughness: 0.87 }), x, y, z)
  paper.name = name
  paper.rotation.x = -Math.PI / 2
  return paper
}

function localLight(parent: T.Group, color: number, power: number, range: number, x: number, y: number, z: number) {
  const lamp = new T.PointLight(color, power, range)
  lamp.position.set(x, y, z)
  parent.add(lamp)
}

const rugTop = 0.01

function rug(parent: T.Group, anisotropy: number) {
  const map = surface(640, 480, ctx => {
    ctx.fillStyle = '#682b3c'
    ctx.fillRect(0, 0, 640, 480)
    for (let i = 0; i < 7; i++) {
      ctx.strokeStyle = i % 2 ? '#b58369' : '#efd4a7'
      ctx.lineWidth = i % 2 ? 2 : 3
      ctx.strokeRect(7 + i * 5, 7 + i * 5, 626 - i * 10, 466 - i * 10)
    }
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 9; col++) {
        const x = 64 + col * 64, y = 72 + row * 84
        ctx.strokeStyle = row === 2 ? '#f4dbaf' : '#d5a081'
        ctx.lineWidth = 3
        for (let arm = 0; arm < 8; arm++) {
          ctx.save()
          ctx.translate(x, y)
          ctx.rotate(arm * Math.PI / 4)
          ctx.beginPath()
          ctx.moveTo(0, 0); ctx.lineTo(0, -17)
          ctx.moveTo(-5, -9); ctx.lineTo(0, -14); ctx.lineTo(5, -9)
          ctx.stroke()
          ctx.restore()
        }
        ctx.fillStyle = '#eccb9e'
        ctx.fillRect(x + 28, y + 36, 4, 4)
      }
    }
    for (let x = 0; x < 640; x += 2) {
      ctx.fillStyle = x % 4 ? '#1d081527' : '#fff2ce19'
      ctx.fillRect(x, 0, 1, 480)
    }
    for (let y = 0; y < 480; y += 3) {
      ctx.fillStyle = '#efc28b20'
      ctx.fillRect(0, y, 640, 1)
    }
  })
  map.anisotropy = anisotropy
  print(parent, 'NordicChristmasRug', map, 3.2, 2.4, 0, rugTop, -1.2)
}

function bauble(parent: T.Group, name: string, material: T.Material, r: number,
  x: number, y: number, z: number, bell = false, onFloor = false) {
  const ball = group(parent, name, x, y, z, onFloor ? 'bauble' : undefined)
  const shape = bell ? new T.LatheGeometry([
    new T.Vector2(0, -0.5), new T.Vector2(0.67, -0.5), new T.Vector2(1, -0.62),
    new T.Vector2(0.73, -0.19), new T.Vector2(0.59, 0.45), new T.Vector2(0.27, 0.76),
    new T.Vector2(0, 0.76),
  ].map(p => p.multiplyScalar(r)), 14) : new T.SphereGeometry(r, 16, 12)
  mesh(ball, shape, material, 0, 0, 0)
  mesh(ball, new T.CylinderGeometry(r * 0.28, r * 0.33, r * 0.31, 10), gold, 0, r * (bell ? 0.76 : 1), 0)
  mesh(ball, new T.TorusGeometry(r * 0.22, r * 0.07, 5, 10), gold, 0, r * (bell ? 1.06 : 1.3), 0)
  ball.rotation.z = onFloor ? 0.94 : 0.12
  return ball
}

function tree(parent: T.Group) {
  const root = group(parent, 'ChristmasTree', -1.8, 0, -2.2, 'christmas-tree')
  mesh(root,new T.CylinderGeometry(.016,.091,1.74,13),mat(0x372119,.93),0,.87,0).castShadow=true
  mesh(root, new T.CylinderGeometry(.49,.52,.032,48),cranberry,0,rugTop+.016,0)
  for (const r of [.37,.42,.47]) {
    mesh(root,new T.TorusGeometry(r,.008,5,56),ivory,0,.041,0).rotation.x=Math.PI/2
  }

  const random=seededRandom(4242), pose=new T.Object3D()
  const leaves = new T.InstancedMesh(firSprig(),new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.84,metalness:0,
    color:0xffffff,emissive:0x142d1d,emissiveIntensity:.24,
  }),432)
  const firDark=new T.Color(0x406f52),firLight=new T.Color(0xb8c5a2), tint=new T.Color()
  leaves.name='FirBranchClusters'
  root.add(leaves)
  const whorls=[34,36,34,32,30,29,28,27,26,24,23,21,19,18,16,14,11,10]
  let instance=0
  for (const [tier,count] of whorls.entries()) {
    const t=tier/(whorls.length-1), radius=.075+.62*(1-t)**1.10, y=.29+1.72*t
    for(let i=0;i<count;i++){
      const angle=i*2*Math.PI/count+tier*1.18+(random()-.5)*.21
      const growth=.70+random()*.34
      const inner = i%4===0
      const skirt=radius*(inner ? .024+random()*.068 : .135+random()*.18)
      pose.position.set(Math.sin(angle)*skirt,y+(random()-.48)*.12,Math.cos(angle)*skirt)
      pose.rotation.set((random()-.57)*.40-.08-t*.23-(inner?.23:0),angle,(random()-.5)*.30)
      pose.scale.set(radius*(.97+random()*.74),radius*(.67+random()*.54),radius*growth)
      pose.updateMatrix()
      leaves.setMatrixAt(instance,pose.matrix)
      leaves.setColorAt(instance++,tint.copy(firDark).lerp(firLight,.23+random()*.75))
    }
  }
  leaves.count=instance
  leaves.computeBoundingSphere()

  const bulbs:T.Vector3[]=[]
  for(let i=0;i<162;i++){
    const t=(i+.32)/162, angle=i*2.39996
    const radius=(.075+.62*(1-t)**1.10)*(.72+random()*.45)
    bulbs.push(new T.Vector3(Math.sin(angle)*radius,.35+1.68*t,Math.cos(angle)*radius))
  }
  const lights=warmFairyLights(bulbs)
  lights.name='TreeFairyLights'
  root.add(lights)
  const beadMaterial = mat(0xdbb777,.22,.68)
  const chain=new T.InstancedMesh(new T.SphereGeometry(.010,7,5),beadMaterial,162)
  chain.name='ChampagneBeadGarlands'
  for(let strand=0;strand<2;strand++){
    const loop:T.Vector3[]=[]
    for(let j=0;j<81;j++){
      const a=j/80*Math.PI*2
      const r=.61-strand*.19+.022*Math.sin(5*a+strand)
      const p=new T.Vector3(Math.sin(a)*r,.65+strand*.53+.037*Math.cos(5*a+strand)-.032*Math.sin(a),Math.cos(a)*r)
      loop.push(p)
      pose.position.copy(p);pose.rotation.set(0,0,0);pose.scale.setScalar(1)
      pose.updateMatrix();chain.setMatrixAt(strand*81+j,pose.matrix)
    }
    tube(root,loop,.0032,beadMaterial)
  }
  chain.computeBoundingSphere()
  root.add(chain)

  const ornaments=group(root,'ornamentsGroup')
  const lacquer=[mat(0xb71c32,.15,.51),mat(0xe4c39b,.19,.54),gold]
  const ribbon=mat(0xaf1736,.54,.10)
  const coneBrown=mat(0x694030,.73)
  const scales=new T.SphereGeometry(1,7,5)
  for(let i=0;i<23;i++){
    const t=(i%7)/7,y=.43+t*1.42, angle=i*2.39996+.26
    const radius=.69*(1-(y-.36)/1.90)+.068
    const at=i<15?ornaments:root
    const name=`TreeOrnament-${i+1}`
    const x=Math.sin(angle)*radius,z=Math.cos(angle)*radius
    const size=.035+(i%3)*.008
    let hanging:T.Group
    if(i%7===5||i%7===6){
      hanging=group(at,name,x,y,z)
      hanging.rotation.y=angle
      if(i%7===5){
        for(const side of [-1,1]){
          const bow=mesh(hanging,new T.TorusGeometry(size*.74,.007,7,14),ribbon,side*size*.85,.018,0)
          bow.scale.y=.64
          bow.rotation.z=side*.41
          box(hanging,ribbon,.016,.056,.009,side*.015,-.019,0,.002).rotation.z=side*.31
        }
        mesh(hanging,new T.SphereGeometry(.013,9,6),ribbon,0,.012,.004)
      }else{
        for(let j=0;j<24;j++){
          const a=j*2.39996,v=j/23,r=(.011+.023*Math.sin(v*Math.PI))*(1-.43*v)
          const scale=mesh(hanging,scales,coneBrown,Math.cos(a)*r,-.050+v*.115,Math.sin(a)*r)
          scale.scale.set(.013,.019,.008);scale.rotation.set(.4,-a+.9,.2)
        }
      }
    }else hanging=bauble(at,name,lacquer[i%3],size,x,y,z,i%5===0)
    if(i<15){
      hanging.userData.detachable=true
      hanging.userData.restRadius=size
    }
    tube(root,[new T.Vector3(x,y+size*1.15,z),new T.Vector3(x*.88,y+.13,z*.88)],.0019,beadMaterial)
  }

  const stars=group(root,'TreeTopStar',0,2.17,0)
  for(const [r,z] of [[.165,-.015],[.120,.018]]){
    const frame=new T.Shape(), hole=new T.Path()
    for(let i=0;i<10;i++){
      const a=Math.PI/2+i*Math.PI/5, outer=r*(i%2?.46:1)
      if(i===0){frame.moveTo(Math.cos(a)*outer,Math.sin(a)*outer);hole.moveTo(Math.cos(a)*outer*.72,Math.sin(a)*outer*.72)}
      else {frame.lineTo(Math.cos(a)*outer,Math.sin(a)*outer);hole.lineTo(Math.cos(a)*outer*.72,Math.sin(a)*outer*.72)}
    }
    frame.closePath();hole.closePath();frame.holes.push(hole)
    mesh(stars,new T.ExtrudeGeometry(frame,{depth:.018,bevelSize:.0028,bevelThickness:.003,bevelSegments:2}),
      lightMat(0xffbc65,.86),0,0,z)
  }
  localLight(root,0xffbd86,3.75,2.50,.36,1.54,.40)
  localLight(root,0xffcf9c,1.86,2.17,.14,2.11,.25)
  return (time:number)=>{lights.material.uniforms.time.value=time}
}

function starGeometry(radius: number, depth: number, bevel: number) {
  const star = new T.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, r = radius * (i % 2 ? 0.43 : 1)
    if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else star.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  star.closePath()
  return new T.ExtrudeGeometry(star, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 })
}

function gifts(parent: T.Group) {
  const parcels = group(parent, 'GiftBoxes')
  const boxes = [
    [-0.6, 0, -1.6, 0x9c2237, 0xe8b258, 0.42, 0.31, 0.39],
    [0.7, 0, -1.9, 0x224b3c, 0xe8c6aa, 0.39, 0.35, 0.42],
    [-1.1, 0, -0.8, 0xf4d8b6, 0xb32440, 0.36, 0.25, 0.32],
    [1.8, 0.72, 0.15, 0x1c324e, 0xc4d6e8, 0.34, 0.31, 0.32],
  ]
  boxes.forEach(([x, y, z, paperColor, ribbonColor, w, h, l], index) => {
    const item = group(parcels, `GiftBox-${index}`, x, y, z, 'gift-box')
    item.userData.boxIndex = index
    item.rotation.y = [0.16, -0.23, 0.13, 0.18][index]
    const content = group(item, 'Wrapping', 0, index === 3 ? 0 : rugTop)
    const paper = mat(paperColor, 0.61)
    const satin = mat(ribbonColor, 0.29, 0.32)
    box(content, paper, w, h, l, 0, h / 2, 0, 0.018).castShadow = true
    box(content, paper, w + 0.018, 0.056, l + 0.018, 0, h - 0.026, 0, 0.012)
    const strip = 0.049
    box(content, satin, w + 0.023, 0.009, strip, 0, h + 0.007, 0, 0.003)
    box(content, satin, strip, 0.01, l + 0.023, 0, h + 0.009, 0, 0.003)
    for (const side of [-1, 1]) {
      box(content, satin, 0.005, h - 0.004, strip, side * (w / 2 + 0.002), h / 2, 0, 0.002)
      box(content, satin, strip, h - 0.004, 0.005, 0, h / 2, side * (l / 2 + 0.002), 0.002)
      const bow = mesh(content, new T.TorusGeometry(0.052, 0.013, 6, 20), satin, side * 0.055, h + 0.032, 0)
      bow.scale.set(1.25, 0.67, 1)
      bow.rotation.set(0.76, side * 0.27, side * 0.19)
    }
    box(content, satin, 0.049, 0.031, 0.035, 0, h + 0.028, 0, 0.01)
  })
}

function bed(parent: T.Group, greeting: GreetingCard) {
  const root = group(parent, 'CabinBed', 1.9, 0, 0.4)
  box(root, metal, 1.29, 0.17, 2.31, 0, 0.115, 0, 0.07)
  box(root, wood, 1.47, 0.33, 2.52, 0, 0.345, 0, 0.09).castShadow = true
  box(root, ivory, 1.34, 0.23, 2.4, 0, 0.605, 0, 0.08).castShadow = true
  box(root, wood, 1.43, 0.95, 0.14, 0, 0.49, 1.18, 0.056)
  box(root, lightMat(0xffa35f, 1.6), 0.023, 0.021, 1.98, -0.72, 0.22, 0, 0.007)
  for (const [x, z, rotation] of [[-0.32, 0.84, 0.07], [0.29, 0.82, -0.12]]) {
    const pillow = mesh(root, new T.SphereGeometry(1, 24, 16), ivory, x, 0.78, z)
    pillow.scale.set(0.29, 0.085, 0.21)
    pillow.rotation.y = rotation
  }
  const card = greeting.texture
  const cardPrint = print(root, 'HiddenChristmasCard', card, 0.34, 0.22, -0.1, 0.724, -0.68)
  cardPrint.userData.interactable = 'christmas-card'
  cardPrint.material.emissiveMap = card
  cardPrint.material.emissive.setHex(0xffd18b)
  cardPrint.material.emissiveIntensity = 0
  const cardLight = new T.PointLight(0xffb86b, 0, 0.65)
  cardLight.name = 'ChristmasCardLight'
  cardLight.position.set(-0.1, 0.79, -0.68)
  root.add(cardLight)
  const blanket = group(root, 'BedBlanket', 0, 0.72, -0.85, 'blanket')
  const geometry = new T.PlaneGeometry(1.50, 0.78, 34, 25)
  geometry.rotateX(-Math.PI / 2)
  const positions = geometry.attributes.position
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), z = positions.getZ(i)
    const shoulder = T.MathUtils.smoothstep(Math.abs(x), 0.58, 0.75)
    const foot = 0.12 * (1 - T.MathUtils.smoothstep(z, -0.39, -0.29))
    positions.setY(i, 0.053 - 0.18 * shoulder - foot +
      0.012 * Math.sin(x * 35 + z * 9) + 0.01 * Math.sin(x * 12 - z * 17))
  }
  geometry.computeVertexNormals()
  const quilt = surface(512, 384, ctx => {
    ctx.fillStyle = '#86334a'; ctx.fillRect(0, 0, 512, 384)
    for (let i = -384; i < 940; i += 29) {
      ctx.strokeStyle = '#671e38'; ctx.lineWidth = 1.4
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 384, 384); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i - 384, 384); ctx.stroke()
    }
    ctx.strokeStyle = '#d1aa86'; ctx.lineWidth = 5; ctx.strokeRect(12, 12, 488, 360)
  })
  mesh(blanket, geometry, new T.MeshStandardMaterial({ map: quilt, roughness: 0.94, side: T.DoubleSide }), 0, 0, 0)
}

function desk(parent: T.Group, glow: T.MeshStandardMaterial) {
  const root = group(parent, 'CabinDesk', -2.1, 0, 0.8)
  box(root, wood, 0.92, 0.11, 1.48, 0, 0.84, 0, 0.045).castShadow = true
  for (const z of [-0.58, 0.58]) box(root, metal, 0.66, 0.8, 0.09, -0.05, 0.4, z)
  const drawer = group(root, 'DeskDrawer', 0.04, 0.68, 0.16, 'drawer')
  drawer.userData.closedPosition = drawer.position.toArray()
  drawer.userData.openDirection = [1, 0, 0]
  drawer.userData.travel = 0.36
  box(drawer, wood, 0.69, 0.034, 0.6, 0, -0.043, 0)
  for (const z of [-0.29, 0.29]) box(drawer, metal, 0.69, 0.103, 0.026, 0, 0.009, z)
  box(drawer, wood, 0.085, 0.115, 0.62, 0.38, -0.0125, 0)
  box(drawer, gold, 0.025, 0.035, 0.21, 0.433, 0.008, 0, 0.012)
  for (let i = 0; i < 2; i++) {
    const photo = surface(768, 896, ctx => {
      ctx.scale(4, 4)
      ctx.fillStyle = '#efe1cc'; ctx.fillRect(0, 0, 192, 224)
      ctx.fillStyle = '#13172d'; ctx.fillRect(12, 12, 168, 169)
      for (let k = 0; k < 48; k++) {
        ctx.fillStyle = k % 3 ? '#7f88af' : '#fff6d8'
        ctx.fillRect(17 + k * 41 % 156, 17 + k * 53 % 158, 2, 2)
      }
      const halo = ctx.createRadialGradient(70, 72, 1, 95, 91, 46)
      halo.addColorStop(0, i ? '#ffdf8e' : '#a5f4ef')
      halo.addColorStop(1, i ? '#783960' : '#223a87')
      ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(95, 93, 43, 0, 7); ctx.fill()
      ctx.font = '12px sans-serif'; ctx.fillStyle = '#43384a'
      ctx.fillText(i ? 'LUNAR TRANSIT' : 'EARTHRISE', 15, 204)
    })
    const paper = print(drawer, `HiddenSpacePolaroid-${i + 1}`, photo, 0.151, 0.18, 0.22 - i * 0.035, -0.024, -0.15 + i * 0.14)
    paper.rotation.z = i ? 0.17 : -0.13
    paper.userData.interactable = 'polaroid-photo'
    paper.userData.photo = photo.image
    paper.userData.caption = i ? '月球掠影 · 月光安静地陪我们过了一个冬夜。' : '地球升起 · 从深空望去，家园仍像一盏温柔的灯。'
  }
  const badge = group(drawer, 'HiddenChristmasBadge', .264, -.019, .175, 'santa-badge')
  mesh(badge, new T.CylinderGeometry(.056, .056, .014, 24), gold, 0, 0, 0)
  mesh(badge, new T.TorusGeometry(.045, .0035, 6, 24), ivory, 0, .008, 0).rotation.x = Math.PI/2
  mesh(badge, starGeometry(.027, .002, .001), ivory, 0, .008, 0).rotation.x = -Math.PI/2

  const lamp = group(root, 'RetroDeskLamp', -0.23, 0.895, -0.45, 'desk-lamp')
  mesh(lamp, new T.CylinderGeometry(0.095, 0.125, 0.03, 24), metal, 0, 0.015, 0)
  tube(lamp, [new T.Vector3(0, 0.025, 0), new T.Vector3(0, 0.28, 0),
    new T.Vector3(0.07, 0.39, 0), new T.Vector3(0.18, 0.4, 0)], 0.017, gold)
  const shade = mat(0x8c6244, 0.38, 0.5)
  shade.side = T.DoubleSide
  mesh(lamp, new T.CylinderGeometry(0.054, 0.132, 0.10, 24, 1, true), shade, 0.18, 0.36, 0)
  mesh(lamp, new T.SphereGeometry(0.042, 12, 10), glow, 0.18, 0.326, 0)
  localLight(lamp, 0xffb274, 3.2, 1.8, 0.18, 0.297, 0)

  const mug = group(root, 'ChristmasMug', 0.19, 0.895, -0.13, 'cocoa-mug')
  const enamel = mat(0xa72744, 0.25)
  enamel.side = T.DoubleSide
  mesh(mug, new T.CylinderGeometry(0.064, 0.050, 0.116, 20, 1, true), enamel, 0, 0.058, 0)
  const rim = mesh(mug, new T.TorusGeometry(0.064, 0.005, 6, 20), ivory, 0, 0.116, 0)
  rim.rotation.x = Math.PI / 2
  mesh(mug, new T.CylinderGeometry(0.056, 0.056, 0.012, 18), mat(0x442819), 0, 0.099, 0)
  mesh(mug, new T.TorusGeometry(0.037, 0.008, 7, 15), enamel, 0.073, 0.061, 0)
  const steamMat = new T.MeshBasicMaterial({ color: 0xece1d7, transparent: true, opacity: 0.18, depthWrite: false })
  const steam = group(mug, 'MugSteam', 0, 0.115, 0)
  for (let i = 0; i < 3; i++) {
    tube(steam, Array.from({length: 11}, (_, j) => {
      const t = j / 10
      return new T.Vector3((i - 1) * 0.021 + Math.sin(t * 7 + i) * t * 0.036,
        t * (0.16 + 0.027 * i), Math.sin(t * 6 + i) * 0.015)
    }), 0.004, steamMat)
  }

  const updateClock=deskStillLife(root)
  const chart = group(root, 'HolographicStarChart', -0.05, 0.895, 0.41, 'hologram')
  mesh(chart, new T.CylinderGeometry(0.14, 0.16, 0.039, 24), metal, 0, 0.020, 0)
  const projection = group(chart, 'StarProjection', 0, 0.19, 0)
  const blue = lightMat(0x62d8ff, 1.1)
  for (const [r, tilt] of [[0.146, 1.31], [0.125, -0.48], [0.102, 0.54]]) {
    mesh(projection, new T.TorusGeometry(r, 0.0028, 5, 32), blue, 0, 0, 0).rotation.x = tilt
  }
  const starGeo = new T.SphereGeometry(0.012, 9, 6)
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4
    mesh(projection, starGeo, blue, Math.sin(a) * 0.109, Math.cos(i * 4) * 0.083, Math.cos(a) * 0.105)
  }
  return (time: number) => {
    updateClock()
    steam.rotation.y = time * 0.64
    steam.scale.y = 0.9 + Math.sin(time * 2.1) * 0.11
    steamMat.opacity = 0.16 + Math.sin(time * 2.8) * 0.038
  }
}

function windowLights(parent: T.Group, glow: T.MeshStandardMaterial) {
  const root = group(parent, 'PanoramicWindowGarland')
  const cable = (x: number) => 2.79 + 0.69 * (Math.cosh(x / 2.48) - 1)
  const points = Array.from({length: 23}, (_, i) => {
    const x = -2.1 + i * 0.191
    return new T.Vector3(x, cable(x), -3.865)
  })
  tube(root, points, 0.012, mat(0x44343a))
  const bulb = new T.SphereGeometry(0.029, 10, 8)
  const socket = new T.CylinderGeometry(0.019, 0.022, 0.034, 8)
  points.forEach((p, i) => {
    mesh(root, socket, gold, p.x, p.y - 0.015, p.z)
    mesh(root, bulb, glow, p.x, p.y - 0.049 - (i % 2) * 0.013, p.z).scale.y = 1.3
  })
}

export function buildFurniture(anisotropy=8) {
  const object = new T.Group()
  object.name = 'ChristmasCabinFurniture'
  const windowBulbs = lightMat(0xffb255)
  const scattered = group(object, 'ScatteredBaubles')
  const finishes = [mat(0xc52a45, 0.19, 0.42), mat(0xd77770, 0.26, 0.48), gold]
  const locations = [[-1.32, -2.22], [-1.01, -2.32], [-1.81, -1.57], [-1.58, -1.32],
    [-0.68, -0.33], [0.51, -0.51], [1.37, -2.12], [1.31, -0.7]]
  locations.forEach(([x, z], i) => {
    const radius = 0.09 + (i % 4) * 0.01
    bauble(scattered, `FloorBauble-${i + 1}`, finishes[i % 3], radius,
      x, radius + (Math.abs(x) < 1.6 ? rugTop : 0), z, false, true)
  })
  rug(object, anisotropy)
  const updateTree = tree(object)
  const greeting = new GreetingCard()
  greeting.texture.anisotropy = anisotropy
  bed(object, greeting)
  gifts(object)
  const updateDesk = desk(object, windowBulbs)
  windowLights(object, windowBulbs)
  const updateTrim=decorateCabin(object)
  buildMusicCorner(object)
  return {
    object,
    greeting,
    canStandAt(x: number, z: number) {
      const radius = 0.22
      const touchesBox = (centerX: number, centerZ: number, halfWidth: number, halfLength: number) =>
        Math.hypot(Math.max(0, Math.abs(x - centerX) - halfWidth),
          Math.max(0, Math.abs(z - centerZ) - halfLength)) < radius
      return !touchesBox(1.9, 0.4, 0.75, 1.26) &&
        !touchesBox(-2.1, 0.8, 0.46, 0.74) &&
        !touchesBox(-1.95,2.52,.54,.40) && !touchesBox(-2.13,3.24,.37,.38) &&
        Math.hypot(x + 1.8, z + 2.2) >= 0.77 + radius
    },
    update(time: number) {
      updateTree(time)
      updateTrim(time)
      windowBulbs.emissiveIntensity = 1.95 + 0.14 * Math.sin(time * 1.23 + 1)
      updateDesk(time)
    },
  }
}
