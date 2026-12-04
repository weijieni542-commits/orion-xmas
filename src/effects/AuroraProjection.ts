import * as T from 'three'

function dome(u: number, v: number, inset = 0) {
  const angle = (u - .5) * Math.PI
  return new T.Vector3((2.79 - inset) * Math.sin(angle),
    1.20 + (2.03 - inset) * Math.cos(angle), .08 + (3.78 - inset) * (2 * v - 1))
}

const surfaceVertex = `
varying vec2 screenUV;
void main() {
  screenUV=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

export class AuroraProjection {
  readonly object = new T.Group()
  private readonly time = { value: 0 }
  private readonly strength = { value: 0 }
  private readonly beam: T.Mesh
  private readonly stars: T.Group
  private readonly chartWorld = new T.Vector3()
  private readonly projection: T.Object3D
  private enabled = false

  constructor(private readonly chart: T.Object3D, private readonly dimCabin: (amount: number) => void) {
    this.object.name = 'CabinAurora'
    this.projection = chart.getObjectByName('StarProjection')!
    const arch = new T.PlaneGeometry(1, 1, 64, 56)
    const uv = arch.attributes.uv, positions = arch.attributes.position
    for (let i = 0; i < positions.count; i++) {
      const p = dome(uv.getX(i), uv.getY(i))
      positions.setXYZ(i, p.x, p.y, p.z)
    }
    arch.computeBoundingSphere()
    this.object.add(new T.Mesh(arch, new T.ShaderMaterial({
      uniforms: { time: this.time, strength: this.strength },
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: surfaceVertex,
      fragmentShader: `
        uniform float time, strength;
        varying vec2 screenUV;
        float silk(float y,float c,float w) { return exp(-pow(abs(y-c)/w,1.5)); }
        void main() {
          vec2 uv=screenUV;
          float phase=uv.x*8.9 + time*.35;
          float fold=.105*sin(phase)+.045*sin(phase*2.2-time*.63)+.041*cos(uv.x*22.+time*.61);
          float green=silk(uv.y+fold,.44+.09*sin(phase*.5),.067);
          float blue=silk(uv.y-fold*.75,.61,.095);
          float pink=silk(uv.y+fold*.63,.30+.085*cos(phase*.74+1.7),.058);
          float thread=.72+.15*cos(uv.x*179.+fold*22.)+.13*sin(uv.x*78.-time*.55);
          float edge=smoothstep(0.,.085,uv.x)*smoothstep(0.,.085,1.-uv.x)*
            smoothstep(0.,.17,uv.y)*smoothstep(0.,.16,1.-uv.y);
          vec3 color=green*vec3(.065,.90,.45)+blue*vec3(.075,.49,.96)+pink*vec3(.71,.15,.54);
          gl_FragColor=vec4(color,strength*edge*thread*.59);
        }`,
    })))

    this.beam = new T.Mesh(new T.CylinderGeometry(.70, .035, 1, 38, 1, true), new T.ShaderMaterial({
      uniforms: { time: this.time, strength: this.strength },
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending,
      vertexShader: surfaceVertex,
      fragmentShader: `
        uniform float time,strength;
        varying vec2 screenUV;
        void main(){
          float height=screenUV.y;
          float shimmer=.77+.23*cos(screenUV.x*62.83185+time*1.45);
          gl_FragColor=vec4(.09,.54,.84,strength*.23*shimmer*pow(1.-height,1.32));
        }`,
    }))
    this.beam.name = 'HologramProjectorBeam'
    this.object.add(this.beam)
    this.stars = this.constellations()
    this.object.add(this.stars)
    this.object.visible = false
  }

  toggle() { this.enabled = !this.enabled }

  reset() { this.enabled = false }

  update(dt: number, scanning: boolean) {
    this.time.value += dt
    this.strength.value = T.MathUtils.damp(this.strength.value, this.enabled ? 1 : 0, 3.8, dt)
    if (!this.enabled && this.strength.value < .008) this.strength.value = 0
    this.dimCabin(scanning ? 0 : this.strength.value)
    this.projection.rotation.y += dt * (.33 + this.strength.value * 1.95)
    this.object.visible = !scanning && this.strength.value > .008
    if (!this.object.visible) return

    this.chart.getWorldPosition(this.chartWorld)
    const base = this.chartWorld.y + .15, height = 3.18 - base
    this.beam.visible = height > .08
    this.beam.position.set(this.chartWorld.x, base + height * .5, this.chartWorld.z)
    this.beam.scale.y = Math.max(.01, height)
    this.stars.children.forEach((star, i) => {
      const spark = star as T.LineSegments<T.BufferGeometry, T.LineBasicMaterial> | T.Points<T.BufferGeometry, T.PointsMaterial>
      spark.material.opacity = this.strength.value * (.22 + .14 * Math.sin(this.time.value * 1.3 + i * 2.1))
    })
  }

  private constellations() {
    const group = new T.Group()
    const patterns = [
      [[.14,.32],[.21,.37],[.23,.48],[.32,.46],[.35,.56]],
      [[.45,.46],[.50,.49],[.54,.54],[.59,.56],[.64,.52]],
      [[.72,.29],[.79,.35],[.86,.32],[.89,.41],[.83,.47]],
      [[.36,.71],[.42,.72],[.48,.77],[.51,.84],[.59,.83]],
    ]
    for (const pattern of patterns) {
      const vertices = pattern.map(([x,y]) => dome(x,y,.034))
      const path: T.Vector3[] = []
      for (let i=1;i<pattern.length;i++) {
        const [x0,y0] = pattern[i-1], [x1,y1] = pattern[i]
        for (let j=0;j<5;j++) {
          path.push(dome(T.MathUtils.lerp(x0,x1,j/5),T.MathUtils.lerp(y0,y1,j/5),.032),
            dome(T.MathUtils.lerp(x0,x1,(j+1)/5),T.MathUtils.lerp(y0,y1,(j+1)/5),.032))
        }
      }
      group.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(path),
        new T.LineBasicMaterial({ color: 0xffc76f, transparent:true, depthWrite:false, blending:T.AdditiveBlending })))
      group.add(new T.Points(new T.BufferGeometry().setFromPoints(vertices),
        new T.PointsMaterial({ color:0xffdc9b, size:.045, transparent:true, depthWrite:false, blending:T.AdditiveBlending })))
    }
    return group
  }
}
