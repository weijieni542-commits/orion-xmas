import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const walnut=new T.MeshStandardMaterial({color:0x371b16,roughness:.42,metalness:.11})
const dark=new T.MeshStandardMaterial({color:0x22171a,roughness:.44})
const brass=new T.MeshStandardMaterial({color:0xde9b48,metalness:.77,roughness:.26})
const bronze=new T.MeshStandardMaterial({color:0x9e5f31,metalness:.77,roughness:.38})
const velvet=new T.MeshStandardMaterial({color:0x303e30,roughness:.94})
const coated=new T.MeshStandardMaterial({color:0x121119,roughness:.24,metalness:.39})
const label=new T.MeshStandardMaterial({color:0xa82234,roughness:.67})
const amber=new T.MeshStandardMaterial({color:0xffba6d,emissive:0xff9f40,emissiveIntensity:1.34})

function fit(parent:T.Object3D, geometry:T.BufferGeometry, mat:T.Material, x:number,y:number,z:number) {
  const object=new T.Mesh(geometry,mat)
  object.position.set(x,y,z);object.receiveShadow=true;parent.add(object)
  return object
}

function box(parent:T.Object3D,mat:T.Material,w:number,h:number,d:number,x:number,y:number,z:number,radius=.018) {
  return fit(parent,new RoundedBoxGeometry(w,h,d,2,radius),mat,x,y,z)
}

function cylinder(parent:T.Object3D,mat:T.Material,r:number,h:number,x:number,y:number,z:number) {
  return fit(parent,new T.CylinderGeometry(r,r,h,40),mat,x,y,z)
}

function curve(parent:T.Object3D,mat:T.Material,points:T.Vector3[],radius:number) {
  return fit(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points),32,radius,10),mat,0,0,0)
}

function musicRug(parent:T.Group) {
  const canvas=document.createElement('canvas');canvas.width=384;canvas.height=512
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#4b242d';ctx.fillRect(0,0,384,512)
  for(let y=-5;y<560;y+=40)for(let x=-5;x<440;x+=42){
    const offset=Math.floor(y/40)%2*21
    ctx.strokeStyle='#b98464';ctx.lineWidth=1.4
    ctx.beginPath();ctx.moveTo(x+offset,y-18);ctx.lineTo(x+offset+15,y)
    ctx.lineTo(x+offset,y+18);ctx.lineTo(x+offset-15,y);ctx.closePath();ctx.stroke()
    ctx.fillStyle='#d5aa79';ctx.fillRect(x+offset-2,y-2,4,4)
  }
  for(let i=0;i<4;i++){
    ctx.strokeStyle=i%2?'#6c3b3b':'#cb976d'
    ctx.lineWidth=i%2?4:2;ctx.strokeRect(6+i*5,6+i*5,372-i*10,500-i*10)
  }
  ctx.globalAlpha=.19
  ctx.fillStyle='#20151a';for(let x=0;x<384;x+=3)ctx.fillRect(x,0,1,512)
  ctx.fillStyle='#ffcca2';for(let y=0;y<512;y+=3)ctx.fillRect(0,y,384,1)
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const rug=fit(parent,new T.PlaneGeometry(1.20,1.66),new T.MeshStandardMaterial({map,roughness:.94}),0,.012,.32)
  rug.rotation.x=-Math.PI/2;rug.name='GramophoneRug'
}

function horn(parent:T.Group) {
  const path=new T.CatmullRomCurve3([
    new T.Vector3(.20,.97,-.153),new T.Vector3(.20,1.14,-.14),new T.Vector3(.17,1.34,-.119),
    new T.Vector3(.25,1.48,-.047),new T.Vector3(.46,1.545,.08),
  ])
  const heights=34,rounds=84,verts:number[]=[],ids:number[]=[]
  const center=new T.Vector3(),dir=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
  const axis=new T.Vector3(0,0,1)
  const radius=(t:number)=>.026+.022*t+.244*t**3.12
  for(let i=0;i<=heights;i++){
    const t=i/heights;path.getPoint(t,center);path.getTangent(t,dir)
    right.crossVectors(dir,axis).normalize();up.crossVectors(dir,right).normalize()
    for(let j=0;j<=rounds;j++){
      const a=j/rounds*Math.PI*2, petals=Math.cos(a*9)
      const r=radius(t)*(1+(.034+.076*t)*petals)
      const curl=t**9*.039*petals
      const p=center.clone().addScaledVector(right,r*Math.cos(a)).addScaledVector(up,r*Math.sin(a)).addScaledVector(dir,curl)
      verts.push(p.x,p.y,p.z)
      if(i&&j){
        const q=i*(rounds+1)+j,p0=q-1,p1=q-rounds-1,p2=p1-1
        ids.push(p2,p0,q,p2,q,p1)
      }
    }
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));geometry.setIndex(ids);geometry.computeVertexNormals()
  const bell=brass.clone();bell.side=T.DoubleSide;bell.roughness=.29
  const shell=fit(parent,geometry,bell,0,0,0);shell.name='PetalledBrassHorn'
  const rim:T.Vector3[] = []
  for(let i=0;i<=rounds;i++){
    const j=(heights*(rounds+1)+i)*3
    rim.push(new T.Vector3(verts[j],verts[j+1],verts[j+2]))
  }
  curve(parent,brass,rim,.009)
  for(let j=0;j<9;j++){
    const seam:T.Vector3[]=[]
    const a=Math.round((j+.5)*rounds/9)
    for(let i=17;i<=heights;i+=2){
      const k=(i*(rounds+1)+a)*3
      seam.push(new T.Vector3(verts[k],verts[k+1],verts[k+2]))
    }
    curve(parent,bronze,seam,.0032)
  }
  const mouth=new T.Object3D()
  mouth.name='GramophoneHornMouth'
  mouth.position.copy(path.getPoint(1)).addScaledVector(path.getTangent(1),.06)
  parent.add(mouth)
}

function armchair(parent:T.Group) {
  const chair=new T.Group()
  chair.name='VelvetListeningChair'
  chair.position.set(-.03,0,.77);chair.rotation.y=-.49
  parent.add(chair)
  for(const a of [-1,1])for(const b of [-1,1]){
    const leg=fit(chair,new T.CylinderGeometry(.029,.024,.31,10),walnut,a*.211,.16,b*.219)
    leg.rotation.z=-a*.11
  }
  box(chair,walnut,.57,.093,.58,0,.337,0,.029)
  box(chair,velvet,.50,.126,.50,0,.415,-.015,.053)
  box(chair,walnut,.54,.52,.086,0,.618,.244,.054).rotation.x=-.11
  box(chair,velvet,.487,.465,.131,0,.616,.206,.058).rotation.x=-.11
  for(const x of [-.275,.275]){
    box(chair,walnut,.064,.089,.50,x,.572,.024,.029)
    box(chair,walnut,.043,.233,.046,x,.445,-.143,.011)
  }
  for(const x of [-.138,0,.138])for(const y of [.55,.68,.81]){
    fit(chair,new T.SphereGeometry(.014,8,6),walnut,x,y,.135)
  }
}

export function buildMusicCorner(parent:T.Group) {
  const corner=new T.Group()
  corner.name='DeepSpaceRecordCorner'
  corner.position.set(-2.10,0,2.47)
  parent.add(corner)
  musicRug(corner)
  armchair(corner)

  const gramophone=new T.Group()
  gramophone.name='VintageGramophone';gramophone.userData.interactable='gramophone'
  gramophone.rotation.y=-.17;corner.add(gramophone)
  for(const a of [-1,1])for(const b of [-1,1]){
    fit(gramophone,new T.LatheGeometry([
      new T.Vector2(.026,0),new T.Vector2(.036,.052),new T.Vector2(.031,.10),
      new T.Vector2(.048,.18),new T.Vector2(.044,.255),new T.Vector2(.055,.31),
    ],16),walnut,a*.272,.005,b*.203)
  }
  box(gramophone,walnut,.69,.416,.55,0,.51,0,.036)
  box(gramophone,dark,.70,.035,.58,0,.72,0,.014)
  for(const y of [.42,.59]){
    box(gramophone,bronze,.556,.103,.015,0,y,-.281,.008)
    box(gramophone,walnut,.54,.09,.021,0,y,-.293,.008)
    box(gramophone,brass,.109,.024,.018,0,y,-.307,.005)
  }
  box(gramophone,walnut,.56,.137,.434,0,.801,0,.028)
  box(gramophone,bronze,.564,.018,.439,0,.864,0,.006)
  box(gramophone,dark,.541,.025,.408,0,.88,0,.006)
  box(gramophone,brass,.068,.025,.006,.143,.816,-.224,.004)
  const record=new T.Group()
  record.name='GramophoneRecord';record.position.set(-.052,.914,-.006);gramophone.add(record)
  cylinder(record,bronze,.199,.027,0,0,0)
  cylinder(record,coated,.190,.008,0,.018,0)
  cylinder(record,label,.060,.0028,0,.024,0)
  cylinder(record,brass,.008,.020,0,.03,0)
  const groove = new T.LineBasicMaterial({color:0xb1aeb9,transparent:true,opacity:.29})
  const grooves:number[]=[]
  for(let i=0;i<27;i++){
    const r=.066+i*.00422
    for(let k=0;k<64;k++){
      const a=k*Math.PI/32,b=(k+1)*Math.PI/32
      grooves.push(Math.cos(a)*r,.023,Math.sin(a)*r,Math.cos(b)*r,.023,Math.sin(b)*r)
    }
  }
  const grooveGeometry=new T.BufferGeometry()
  grooveGeometry.setAttribute('position',new T.Float32BufferAttribute(grooves,3))
  record.add(new T.LineSegments(grooveGeometry,groove))
  for(let i=0;i<13;i++){
    const a=i*2*Math.PI/13+.43
    const marker=box(record,brass,.0035,.0016,.012,Math.sin(a)*.038,.026,Math.cos(a)*.038,.0005)
    marker.rotation.y=a
  }
  const arm=new T.Group()
  arm.name='GramophoneTonearm';arm.position.set(.21,.93,.13);gramophone.add(arm)
  cylinder(gramophone,brass,.037,.053,.21,.925,.13)
  curve(arm,brass,[
    new T.Vector3(0,0,0),new T.Vector3(-.012,.039,-.091),
    new T.Vector3(-.056,.044,-.150),new T.Vector3(-.073,.023,-.203),
  ],.0085)
  box(arm,bronze,.036,.020,.033,-.075,.020,-.209,.004)
  box(arm,coated,.005,.022,.006,-.075,.004,-.218,.001)
  horn(gramophone)

  const lamp=new T.Group()
  lamp.position.set(-.26,.733,.142);corner.add(lamp)
  cylinder(lamp,bronze,.054,.019,0,.02,0)
  cylinder(lamp,brass,.010,.19,0,.117,0)
  fit(lamp,new T.CylinderGeometry(.038,.079,.076,22,1,true),amber,0,.219,0)
  const warm=new T.PointLight(0xffb471,2.65,2.22)
  warm.position.set(-.34,1.18,.20);corner.add(warm)
}
