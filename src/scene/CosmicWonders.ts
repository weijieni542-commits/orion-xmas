import * as T from 'three'
import { buildSaturn } from './Saturn'
import { WarpTunnel, warpDuration } from './WarpTunnel'

export const regions = ['地月轨道', '巨型发光土星环', '玫瑰深空星云'] as const

const vertex = `
varying vec3 p; varying vec3 n; varying vec2 t;
void main(){p=position;n=normalize(normalMatrix*normal);t=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`

export class CosmicWonders {
  readonly saturn: T.Group
  private readonly tunnel = new WarpTunnel()
  private readonly nebulaGain={value:1}
  private readonly roseStars: T.PointsMaterial
  readonly rose = new T.Group()
  readonly travel = new T.Group()
  private readonly rays: T.LineSegments<T.BufferGeometry,T.ShaderMaterial>
  private readonly rayData: { x:number; y:number; z:number; speed:number }[] = []
  private readonly meteors: { mesh: T.Mesh<T.PlaneGeometry,T.ShaderMaterial>; age:number; life:number; x:number; y:number; z:number; speed:number }[] = []
  private readonly sharedTime = {value:0}
  private readonly warpGlow = {value:0}

  constructor() {
    this.saturn=buildSaturn(this.sharedTime)
    this.rose.name='RoseNebulaRegion'
    const cloud=new T.Mesh(new T.SphereGeometry(960,44,30),new T.ShaderMaterial({
      side:T.BackSide,depthWrite:false,vertexShader:vertex,uniforms:{gain:this.nebulaGain},
      fragmentShader:`
        varying vec3 p;uniform float gain;
        float hash(vec3 q){q=fract(q*.3183+vec3(.17,.35,.69));q*=17.;return fract(q.x*q.y*q.z*(q.x+q.y+q.z));}
        float noise(vec3 q){
          vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);vec3 x=vec3(1,0,0),y=x.yxy,z=x.yyx;
          return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
            mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+x+y+z),f.x),f.y),f.z);
        }
        float fb(vec3 q){float v=0.,h=.52;for(int i=0;i<6;i++){v+=noise(q)*h;q=q*2.08+5.7;h*=.5;}return v;}
        void main(){
          vec3 d=normalize(p);
          float arch=abs(d.y+.44*d.x+.12*sin(d.x*7.))+abs(d.z+.82)*.38;
          float wisps=fb(d*12.+fb(d*4.7)*3.5);
          float dust=fb(d*30.+1.1);
          float glow=exp(-arch*5.)*smoothstep(.22,.77,wisps);
          vec3 violet=vec3(.12,.036,.25),rose=vec3(.51,.079,.183),gold=vec3(.77,.32,.083);
          vec3 color=mix(violet,rose,smoothstep(.32,.65,fb(d*8.+4.)));
          color+=gold*pow(max(0.,dust),2.7)*.90;
          gl_FragColor=vec4(vec3(.008,.004,.017)+color*glow*(.5+dust*.56)*gain,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.rose.add(cloud)
    const cluster = new T.BufferGeometry(), xyz:number[]=[], colors:number[]=[]
    let seed=14171
    const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
    const color=new T.Color()
    for(let i=0;i<480;i++){
      const arm=i%3, angle=rand()*6.283, r=Math.sqrt(rand())
      xyz.push(arm*42-40+Math.cos(angle)*r*38,10-arm*7+Math.sin(angle)*r*17,-150-rand()*190)
      color.setHex(i%3===0?0xffc382:i%3===1?0xffa4d8:0xa9baff).multiplyScalar(.55+rand()*.9)
      colors.push(color.r,color.g,color.b)
    }
    cluster.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    cluster.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    const starMap=document.createElement('canvas')
    starMap.width=starMap.height=32
    const ctx=starMap.getContext('2d')!, halo=ctx.createRadialGradient(16,16,0,16,16,16)
    halo.addColorStop(0,'rgba(255,255,255,1)');halo.addColorStop(.27,'rgba(255,255,255,.58)')
    halo.addColorStop(1,'rgba(255,255,255,0)')
    ctx.fillStyle=halo;ctx.fillRect(0,0,32,32)
    this.roseStars=new T.PointsMaterial({
      vertexColors:true,map:new T.CanvasTexture(starMap),size:1.35,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    })
    this.rose.add(new T.Points(cluster,this.roseStars))

    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.BufferAttribute(new Float32Array(576*6),3).setUsage(T.DynamicDrawUsage))
    geom.setAttribute('end',new T.Float32BufferAttribute(Array.from({length:1152},(_,i)=>i%2),1))
    this.rays=new T.LineSegments(geom,new T.ShaderMaterial({
      uniforms:{gain:this.warpGlow}, transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:`attribute float end;varying float tail;void main(){tail=end;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`uniform float gain;varying float tail;void main(){gl_FragColor=vec4(mix(vec3(.16,.52,1.7),vec3(1.34,1.43,1.85),tail),gain*tail*.87);}`,
    }))
    this.rays.name='WarpStarlines';this.rays.frustumCulled=false
    this.travel.add(this.rays,this.tunnel.object)
    for(let i=0;i<576;i++){
      const a=rand()*Math.PI*2,r=1.8+Math.sqrt(rand())*45
      this.rayData.push({x:Math.cos(a)*r,y:1.6+Math.sin(a)*r,z:rand()*144,speed:65+rand()*66})
    }
    const meteorShape=new T.PlaneGeometry(1,1)
    for(let i=0;i<24;i++){
      const mat=new T.ShaderMaterial({
        uniforms:{fade:{value:0}},vertexShader:vertex,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
        fragmentShader:`
          uniform float fade; varying vec2 t;
          void main(){
            float tip=pow(t.x,3.0);
            float glow=exp(-pow((t.y-.5)*3.7,2.))*tip;
            float head=exp(-pow((t.x-.884)*22.,2.)-pow((t.y-.5)*7.,2.));
            gl_FragColor=vec4(mix(vec3(.21,.49,1.26),vec3(1.65,1.28,1.05),head),fade*(.52*glow+.6*head));
          }`,
      })
      const mesh=new T.Mesh(meteorShape,mat);mesh.visible=false;mesh.rotation.z=-.46
      this.travel.add(mesh)
      this.meteors.push({mesh,age:0,life:0,x:0,y:0,z:0,speed:0})
    }
  }

  shower() {
    const slots=this.meteors.filter(m=>m.life===0)
    const count=Math.min(slots.length,5+Math.floor(Math.random()*4))
    for(let i=0;i<count;i++){
      const m=slots[i]
      m.age=-i*.21-Math.random()*.12;m.life=.77+Math.random()*.51
      m.x=-13+Math.random()*19;m.y=3.5+Math.random()*4.1;m.z=-18-Math.random()*15
      m.speed=10+Math.random()*8;m.mesh.scale.set(4.7+Math.random()*4,.26+Math.random()*.24,1)
    }
    return count>0
  }

  reset() {
    for (const m of this.meteors) {m.life=0;m.mesh.visible=false}
    this.warpGlow.value=0
    this.tunnel.update(warpDuration,false)
  }

  update(dt:number,warp:number,scan:boolean,phase=warpDuration,sceneGain=1) {
    this.sharedTime.value+=dt
    this.travel.visible=!scan
    this.tunnel.update(phase,scan)
    this.nebulaGain.value=sceneGain
    this.roseStars.opacity=sceneGain
    this.rays.visible=warp>.006
    this.warpGlow.value=warp
    if(this.rays.visible){
      const p=this.rays.geometry.attributes.position
      this.rayData.forEach((s,i)=>{
        s.z=(s.z+dt*s.speed*(.25+warp))%144
        const z=-150+s.z
        p.setXYZ(i*2,s.x,s.y,z-.45-warp*(12+s.speed*.093))
        p.setXYZ(i*2+1,s.x,s.y,z)
      })
      p.needsUpdate=true
    }
    for(const m of this.meteors){
      if(!m.life)continue
      m.age+=dt
      if(m.age<0) continue
      if(m.age>=m.life){m.life=0;m.mesh.visible=false;continue}
      const t=m.age/m.life
      m.mesh.visible=true
      m.mesh.position.set(m.x+m.age*m.speed,m.y-m.age*m.speed*.51,m.z)
      m.mesh.material.uniforms.fade.value=Math.sin(Math.PI*t)**.62
    }
  }
}
