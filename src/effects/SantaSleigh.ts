import * as T from 'three'

type Pair = [number, number]
type Spark = [number, number, number, number, number]
const duration = 9

// Each form is drawn in its side elevation, with a shallow depth so it reads from EVA too.
class SparkDrawing {
  readonly points: Spark[] = []
  private seed = 9821

  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  dot(x: number, y: number, brightness = 1, width = .025) {
    const jitter = () => (this.random() - .5) * 2 * width
    this.points.push([x + jitter(), y + jitter(), jitter() * 1.8, brightness, this.random()])
  }

  stroke(path: Pair[], density = 26, width = .021, brightness = 1) {
    for (let i = 1; i < path.length; i++) {
      const [x,y] = path[i-1], [u,v] = path[i]
      const count = Math.max(1,Math.ceil(Math.hypot(u-x,v-y)*density))
      for (let j = 0; j < count; j++) this.dot(T.MathUtils.lerp(x,u,j/count), T.MathUtils.lerp(y,v,j/count),brightness,width)
    }
  }

  ellipse(x: number, y: number, rx: number, ry: number, count: number, twist = 0) {
    for (let i = 0; i < count; i++) {
      const a=this.random()*Math.PI*2, r=Math.sqrt(this.random())
      const aX=Math.cos(a)*r*rx, aY=Math.sin(a)*r*ry
      this.dot(x + aX*Math.cos(twist)-aY*Math.sin(twist), y+aX*Math.sin(twist)+aY*Math.cos(twist),.54,.024)
    }
  }
}

function reindeer() {
  const deer = new SparkDrawing(), legs = new SparkDrawing()
  deer.ellipse(-.12,.05,.43,.19,158)
  deer.ellipse(.24,.25,.13,.29,72,-.48)
  deer.ellipse(.45,.51,.22,.112,83,-.18)
  deer.stroke([[-.48,.07],[-.58,.17],[-.66,.14],[-.56,.05]])
  deer.stroke([[.33,.58],[.26,.69],[.20,.67],[.30,.55]],34)
  deer.stroke([[.42,.58],[.38,.73],[.46,.89],[.41,1.01]],43,.016)
  deer.stroke([[.40,.72],[.25,.80],[.22,.91]],35,.015)
  deer.stroke([[.44,.82],[.57,.82],[.63,.92]],38,.015)
  deer.stroke([[.34,.78],[.31,.93],[.23,.97]],35,.013)
  deer.stroke([[.54,.50],[.66,.46],[.62,.43]],36,.026,1.13)
  deer.stroke([[-.44,.00],[-.22,-.13],[.06,-.11],[.22,.05],[.28,.31],[.39,.49]],35,.016)
  legs.stroke([[-.39,-.04],[-.54,-.24],[-.42,-.38],[-.28,-.43]],43,.024)
  legs.stroke([[-.25,-.06],[-.34,-.26],[-.24,-.42],[-.15,-.46]],39,.016,.75)
  legs.stroke([[.15,-.05],[.33,-.21],[.48,-.17],[.56,-.22]],43,.024)
  legs.stroke([[.19,-.08],[.28,-.29],[.40,-.32],[.46,-.36]],38,.018,.75)
  return { body: deer.points, legs: legs.points }
}

function sleigh() {
  const sketch = new SparkDrawing()
  const lower: Pair[] = [[-1.18,-.37],[-.95,-.45],[-.56,-.46],[.30,-.44],[.75,-.39],[1.01,-.24],[1.07,-.13],[1.02,-.06],[.94,-.09]]
  sketch.stroke(lower,70,.019)
  sketch.stroke(lower.map(([x,y])=>[x-.1,y+.042]),37,.014,.64)
  sketch.stroke([[-.75,-.39],[-.67,-.20],[.43,-.16],[.55,-.37]],42)
  sketch.stroke([[-.89,.54],[-.77,.53],[-.67,.41],[-.67,.27],[-.54,.14],[.23,.15],[.46,.29],[.57,.33],[.66,.25],[.54,-.06],[.42,-.18],[-.64,-.20],[-.82,-.12],[-.90,.49]],52,.026)
  sketch.ellipse(-.13,-.03,.60,.16,232)
  sketch.ellipse(-.51,.28,.21,.26,103,-.25)
  sketch.ellipse(-.10,.40,.126,.195,83,.25)
  sketch.ellipse(-.09,.65,.105,.11,54)
  sketch.stroke([[-.18,.72],[-.04,.78],[.035,.73],[.04,.64]],42,.02)
  sketch.stroke([[-.10,.53],[.12,.46],[.29,.48],[1.36,.30],[2.9,.32],[4.6,.36],[6.4,.44]],23,.012,.56)
  return sketch.points
}

const sparkMaterial = () => new T.ShaderMaterial({
  uniforms: { time: { value: 0 }, gain: { value: 0 } },
  transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  vertexShader: `
    uniform float time,gain;
    attribute vec2 sparkle;
    varying vec3 tint;
    varying float alpha;
    void main(){
      vec4 view=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*view;
      float s=.74+.26*sin(time*4.+sparkle.y*97.);
      gl_PointSize=clamp((43.+48.*sparkle.y)*s/max(1.,-view.z),1.4,10.0);
      tint=mix(vec3(1.56,.66,.16),vec3(1.50,1.23,.84),sparkle.y);
      alpha=gain*sparkle.x*s*.78;
    }`,
  fragmentShader: `
    varying vec3 tint;
    varying float alpha;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float r=dot(p,p);
      gl_FragColor=vec4(tint,alpha*exp(-r*3.3)*(1.-smoothstep(.65,1.,r)));
    }`,
})

function points(sparks: Spark[], material: T.ShaderMaterial, usage: T.Usage = T.StaticDrawUsage) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(sparks.flatMap(([x,y,z])=>[x,y,z]),3).setUsage(usage))
  geometry.setAttribute('sparkle', new T.Float32BufferAttribute(sparks.flatMap(([, , ,a,s])=>[a,s]),2).setUsage(usage))
  return new T.Points(geometry,material)
}

interface TrailSpark { age: number; x: number; y: number; z: number; seed: number }

export class SantaSleigh {
  readonly object = new T.Group()
  private readonly pack = new T.Group()
  private readonly material = sparkMaterial()
  private readonly trailMaterial = sparkMaterial()
  private readonly trail: T.Points
  private readonly offsets: TrailSpark[]
  private readonly deer: { silhouette: T.Group; legs: T.Points }[] = []
  private readonly position = new T.Vector3()
  private time = duration

  constructor() {
    this.object.name = 'DeepSpaceSantaSleigh'
    this.pack.add(points(sleigh(),this.material))
    this.object.add(this.pack)
    const form = reindeer()
    const body = points(form.body,this.material)
    const legs = points(form.legs,this.material)
    for(let i=0;i<4;i++){
      const silhouette = new T.Group()
      const hooves = legs.clone()
      silhouette.name = `Reindeer${i+1}`
      silhouette.add(body.clone(),hooves)
      this.pack.add(silhouette)
      this.deer.push({silhouette,legs:hooves})
    }
    const random = new SparkDrawing()
    this.offsets = Array.from({length: 118}, (_, i) => ({
      age:i/117*2.6, x:random.random()-.5, y:random.random()-.5, z:random.random()-.5, seed:random.random(),
    }))
    this.trail = points(this.offsets.map(o=>[0,0,0,0,o.seed]),this.trailMaterial,T.DynamicDrawUsage)
    this.trail.name = 'SantaStardustTrail'
    this.trail.frustumCulled = false
    this.object.add(this.trail)
    this.object.visible = false
  }

  trigger() {
    if (this.active) return false
    this.time = 0
    this.object.visible = true
    return true
  }

  reset() {
    this.time = duration
    this.object.visible = false
  }

  get active() { return this.time < duration }
  get progress() { return this.time/duration }

  update(dt: number) {
    if (!this.active) return
    this.time = Math.min(duration,this.time+dt)
    if (!this.active) { this.object.visible = false; return }
    this.path(this.time,this.pack.position)
    this.material.uniforms.time.value = this.time
    this.material.uniforms.gain.value = T.MathUtils.smoothstep(this.time,0,.70) *
      (1-T.MathUtils.smoothstep(this.time,8,9))
    this.pack.rotation.z = .045*Math.cos(this.progress*Math.PI)
    this.deer.forEach(({silhouette,legs},i) => {
      const phase = this.time*8.3-i*1.55
      silhouette.position.set(1.63+i*1.38,.21 + .085*i+.11*Math.sin(phase),-.05*i)
      silhouette.rotation.z = .11*Math.sin(phase+.6)
      legs.rotation.z = .40*Math.sin(phase)
      legs.scale.y = .87+.19*Math.cos(phase)
    })

    const sites=this.trail.geometry.attributes.position, sparkle=this.trail.geometry.attributes.sparkle
    for(let i=0;i<this.offsets.length;i++){
      const o=this.offsets[i], birth = this.time-o.age
      this.path(Math.max(0,birth),this.position)
      const spread=.16+o.age*.44
      sites.setXYZ(i,this.position.x-1.18+o.x*spread,this.position.y-.25+o.y*spread,this.position.z+o.z*spread)
      sparkle.setX(i,birth<0 ? 0 : Math.pow(1-o.age/2.65,1.6)*this.material.uniforms.gain.value*.69)
    }
    sites.needsUpdate=true
    sparkle.needsUpdate=true
    this.trailMaterial.uniforms.gain.value=1
    this.trailMaterial.uniforms.time.value=this.time
  }

  private path(seconds: number, out: T.Vector3) {
    const p=seconds/duration
    out.set(-17.8+30.4*p, 2.14+Math.sin(p*Math.PI)*.88+.58*p,-16.5+.8*Math.sin(p*Math.PI))
  }
}
