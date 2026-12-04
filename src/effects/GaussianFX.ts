import * as T from 'three'

export interface SplatAssetLoader {
  load(source: URL): Promise<T.Object3D>
}

const vertexShader = `
  uniform float age;
  attribute vec3 origin, velocity, tint;
  attribute vec4 motion;
  attribute vec2 timing;
  varying vec2 kernel;
  varying vec4 light;
  void main() {
    float t = clamp(age / timing.x, 0., 1.);
    float seed = timing.y;
    vec3 move = velocity * ((1.-exp(-age*1.4))/1.4);
    float drift = age * .12 * motion.w;
    move += vec3(cos(age*4.+seed)-cos(seed), .13*age, sin(age*4.+seed)-sin(seed))*drift;
    vec3 center = origin + move;
    vec4 view = modelViewMatrix * vec4(center,1.);
    vec2 quad = uv*2.-1.;
    float angle = motion.z+age*.83;
    mat2 spin=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    float size = motion.x*(.85+.15*sin(seed+age*9.))*(1.-.53*t);
    view.xy += spin * (quad * vec2(size*motion.y,size));
    gl_Position = projectionMatrix * view;
    kernel = quad;
    light = vec4(tint,(1.-smoothstep(.14,1.,t))*min(1.,age*55.));
  }`

const fragmentShader = `
  varying vec2 kernel;
  varying vec4 light;
  void main(){
    float d=dot(kernel,kernel);
    float density=exp(-d*3.7)*(1.-smoothstep(.68,1.,d));
    gl_FragColor = vec4(light.rgb,density*light.a);
  }`

interface Particle {
  offset: T.Vector3
  velocity: T.Vector3
  color: T.Color
  size: number
  stretch: number
  life: number
  swirl: number
}

const giftColors = [0xffb858, 0xff5591, 0xffe6bc, 0x78c9ff]
const heartColors = [0xff63a4, 0xff8cc1, 0xffc8aa]
const goldColors = [0xffb753, 0xffdc9b]
const pick = (colors: number[]) => new T.Color(colors[Math.floor(Math.random() * colors.length)]).multiplyScalar(2.15)
const random = (a: number, b: number) => a + (b - a) * Math.random()

export class GaussianFX {
  readonly object = new T.Group()
  private readonly bursts: { mesh: T.Mesh<T.InstancedBufferGeometry, T.ShaderMaterial>; lifetime: number; age: number }[] = []

  private readonly material = new T.ShaderMaterial({
    uniforms: { age: { value: 0 } },
    vertexShader, fragmentShader,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  })

  constructor(private readonly camera: T.Camera, private readonly assetLoader?: SplatAssetLoader) {
    this.object.name = 'GaussianFX'
  }

  async load(source: URL) {
    if (!this.assetLoader) throw new Error('Register a SplatAssetLoader to load external 3DGS assets.')
    const asset = await this.assetLoader.load(source)
    this.object.add(asset)
    return asset
  }

  triggerGiftExplosion(position: T.Vector3) {
    this.emit(position, [
      ...this.scatter(512, giftColors, 1.7, 3.9, 0.027, 2.05),
      ...this.heart(position, 100, 0.19, 1.03, 1.68, 1),
    ])
  }

  triggerHeartBurst(position: T.Vector3) {
    this.emit(position, this.heart(position, 120, 0.20, 0.48, 1.65, 0.38))
  }

  triggerCelebration(position: T.Vector3) {
    const colors = [0xffbd55, 0xffd996, 0xff579e, 0xffa2bd]
    const sparks = this.scatter(142, colors, .9, 2.05, .026, 1.55)
    this.emit(position, sparks.map(spark => {
      spark.velocity.y *= .58
      return spark
    }))
  }

  triggerMusicSparkles(position: T.Vector3) {
    const sparks = this.scatter(3, [0xffd27c, 0xffefa8], .07, .21, .018, 1.18)
    for (const spark of sparks) {
      spark.velocity.y = .17 + Math.random()*.15
      spark.offset.x = (Math.random()-.5)*.12
      spark.offset.z = (Math.random()-.5)*.08
    }
    this.emit(position, sparks)
  }

  triggerStarDust(position: T.Vector3) {
    this.emit(position, this.scatter(36, goldColors, 0.25, 0.88, 0.018, 1.05))
  }

  update(dt: number) {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const burst = this.bursts[i]
      burst.age += dt
      if (burst.age >= burst.lifetime) this.release(i)
    }
  }

  clear() {
    while (this.bursts.length) this.release(this.bursts.length - 1)
  }

  dispose() {
    this.clear()
    this.material.dispose()
    this.object.removeFromParent()
  }

  private scatter(count: number, colors: number[], low: number, high: number, size: number, life: number): Particle[] {
    return Array.from({ length: count }, () => {
      const y = random(-1, 1), a = random(0, Math.PI * 2), r = Math.sqrt(1 - y * y)
      return {
        offset: new T.Vector3(),
        velocity: new T.Vector3(r * Math.cos(a), y * 0.72 + 0.18, r * Math.sin(a)).multiplyScalar(random(low, high)),
        color: pick(colors), size: size * random(0.56, 1.5), stretch: random(1, 2.1),
        life: life * random(0.58, 1), swirl: random(0.4, 1.5),
      }
    })
  }

  private heart(position: T.Vector3, count: number, start: number, end: number, life: number, rise: number): Particle[] {
    this.camera.updateMatrixWorld()
    const right = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0)
    const up = new T.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1)
    const depth = new T.Vector3().subVectors(this.camera.position, position).normalize()
    return Array.from({ length: count }, (_, i) => {
      const a = i * 2 * Math.PI / count
      const x = Math.sin(a) ** 3
      const y = (13 * Math.cos(a) - 5 * Math.cos(2*a) - 2 * Math.cos(3*a) - Math.cos(4*a) + 2.5) / 16
      const shape = right.clone().multiplyScalar(x).addScaledVector(up, y)
      return {
        offset: shape.clone().multiplyScalar(start).addScaledVector(depth, random(-0.037, 0.037)),
        velocity: shape.multiplyScalar(end).addScaledVector(up, rise),
        color: pick(heartColors), size: random(0.031, 0.052), stretch: random(1, 1.35), life, swirl: 0,
      }
    })
  }

  private emit(position: T.Vector3, particles: Particle[]) {
    if (this.bursts.length >= 12) this.release(0)
    const plane = new T.PlaneGeometry(2, 2)
    const geometry = new T.InstancedBufferGeometry()
    geometry.index = plane.index
    geometry.setAttribute('position', plane.attributes.position)
    geometry.setAttribute('uv', plane.attributes.uv)
    const offsets: number[] = [], velocities: number[] = [], colors: number[] = [], motion: number[] = [], timing: number[] = []
    let lifetime = 0
    for (const p of particles) {
      offsets.push(...p.offset.toArray())
      velocities.push(...p.velocity.toArray())
      colors.push(p.color.r, p.color.g, p.color.b)
      motion.push(p.size, p.stretch, random(0, 6.28), p.swirl)
      timing.push(p.life, random(0, 6.28))
      lifetime = Math.max(lifetime, p.life)
    }
    for (const [name, data, width] of [
      ['origin', offsets, 3], ['velocity', velocities, 3], ['tint', colors, 3], ['motion', motion, 4], ['timing', timing, 2],
    ] as const) {
      geometry.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(data), width))
    }
    geometry.instanceCount = particles.length
    const mesh = new T.Mesh(geometry, this.material)
    const burst = { mesh, lifetime, age: 0 }
    mesh.onBeforeRender = () => {
      this.material.uniforms.age.value = burst.age
      this.material.uniformsNeedUpdate = true
    }
    mesh.name = 'GaussianParticleBatch'
    mesh.position.copy(position)
    mesh.frustumCulled = false
    this.object.add(mesh)
    this.bursts.push(burst)
  }

  private release(index: number) {
    const [{ mesh }] = this.bursts.splice(index, 1)
    mesh.removeFromParent()
    mesh.geometry.dispose()

  }
}
