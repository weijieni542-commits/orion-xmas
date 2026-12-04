import * as T from 'three'
import type { Floatable } from '../core/InteractionManager'

interface Body {
  velocity: T.Vector3
  spin: T.Vector3
  offset: T.Vector3
  radius: number
  initialY: number
  age: number
  startPosition: T.Vector3
  startRotation: T.Quaternion
  returnAt: number
}

const axes = ['x', 'y', 'z'] as const
const low = new T.Vector3(-2.6, 0.25, -3.5)
const high = new T.Vector3(2.6, 3.0, 3.5)
const duration = 1.2
const random = (spread: number) => (Math.random() * 2 - 1) * spread

export class ZeroGravitySystem {
  private readonly bodies = new Map<Floatable, Body>()
  private readonly position = new T.Vector3()
  private readonly center = new T.Vector3()
  private readonly rotation = new T.Quaternion()
  private readonly parentRotation = new T.Quaternion()
  private readonly increment = new T.Quaternion()
  private readonly euler = new T.Euler()
  private readonly dust: T.Points<T.BufferGeometry, T.ShaderMaterial>
  private mode: 'still' | 'floating' | 'returning' = 'still'
  private time = 0
  private returnTime = 0

  constructor(scene: T.Scene, private readonly objects: Floatable[]) {
    const positions = Array.from({ length: 154 }, () =>
      [random(2.54), 0.33 + Math.random() * 2.6, random(3.42)]).flat()
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    const material = new T.ShaderMaterial({
      uniforms: { time: { value: 0 }, fade: { value: 0 } },
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `
        uniform float time;
        varying float shimmer;
        void main() {
          vec3 p = position;
          p.y = .3 + mod(p.y-.3+time*.19,2.65);
          p.x += sin(time*.72+position.z*4.)*.055;
          vec4 view = modelViewMatrix * vec4(p,1.);
          gl_Position = projectionMatrix * view;
          gl_PointSize = clamp(12./-view.z,1.45,5.);
          shimmer = (.32+.68*pow(.5+.5*sin(time*2.+p.z*16.),2.))
            *smoothstep(.3,.55,p.y)*(1.-smoothstep(2.6,2.95,p.y));
        }`,
      fragmentShader: `
        uniform float fade;
        varying float shimmer;
        void main() {
          vec2 p=gl_PointCoord*2.-1.;
          gl_FragColor=vec4(1.,.62,.23,exp(-dot(p,p)*4.)*fade*shimmer*.55);
        }`,
    })
    this.dust = new T.Points(geometry, material)
    this.dust.name = 'ZeroGravityStardust'
    this.dust.visible = false
    scene.add(this.dust)
  }

  get active() { return this.mode === 'floating' }
  get controlling() { return this.mode !== 'still' }

  toggle() {
    if (this.active) {
      this.mode = 'returning'
      this.returnTime = 0
      for (const entry of this.objects) {
        const body = this.bodies.get(entry) ?? this.create(entry)
        this.captureReturn(entry, body)
      }
    } else {
      this.mode = 'floating'
      this.bodies.clear()
    }
    return this.active
  }

  reset() {
    this.mode = 'still'
    this.bodies.clear()
    this.dust.material.uniforms.fade.value = 0
    this.dust.visible = false
  }

  update(dt: number) {
    this.time += dt
    const fade = this.dust.material.uniforms.fade
    fade.value = T.MathUtils.damp(fade.value, this.active ? 1 : 0, 5, dt)
    this.dust.visible = fade.value > 0.008
    this.dust.material.uniforms.time.value = this.time
    if (!this.controlling) return

    for (const entry of this.bodies.keys()) {
      if (!this.objects.includes(entry)) this.bodies.delete(entry)
    }
    if (this.mode === 'returning') this.returnTime = Math.min(duration, this.returnTime + dt)
    for (const entry of this.objects) {
      let body = this.bodies.get(entry)
      if (!body) {
        body = this.create(entry)
        if (this.mode === 'returning') this.captureReturn(entry, body)
      }
      if (this.active) this.float(entry, body, dt)
      else this.restore(entry, body)
    }
    if (this.mode === 'returning' && this.returnTime >= duration) {
      this.mode = 'still'
      this.bodies.clear()
    }
  }

  private create(entry: Floatable) {
    const object = entry.object
    object.getWorldPosition(this.position)
    object.getWorldQuaternion(this.rotation)
    const initialY = this.center.copy(entry.centerOffset).applyQuaternion(this.rotation).add(this.position).y
    const body: Body = {
      velocity: new T.Vector3(random(.36), .31 + Math.random() * .35, random(.34)),
      spin: new T.Vector3(random(.41), random(.55), random(.37)),
      radius: entry.radius,
      offset: entry.centerOffset,
      initialY, age: 0,
      startPosition: new T.Vector3(), startRotation: new T.Quaternion(), returnAt: 0,
    }
    this.bodies.set(entry, body)
    return body
  }

  private float(entry: Floatable, body: Body, dt: number) {
    body.age += dt
    const object = entry.object
    object.getWorldPosition(this.position)
    object.getWorldQuaternion(this.rotation)
    this.center.copy(body.offset).applyQuaternion(this.rotation).add(this.position)
    this.center.addScaledVector(body.velocity, dt)
    const ramp = T.MathUtils.smoothstep(body.age, 0, 1.08)
    for (const axis of axes) {
      const min = low[axis] + body.radius
      const floor = axis === 'y' ? T.MathUtils.lerp(Math.min(body.initialY, min), min, ramp) : min
      const max = high[axis] - body.radius
      if (this.center[axis] < floor || this.center[axis] > max) {
        const direction = this.center[axis] < floor ? 1 : -1
        this.center[axis] = T.MathUtils.clamp(this.center[axis], floor, max)
        if (body.velocity[axis] * direction < 0) body.velocity[axis] *= -0.76
      }
    }
    body.velocity.x += Math.sin(this.time * .61 + body.spin.y * 24) * dt * .025
    body.velocity.z += Math.cos(this.time * .54 + body.spin.x * 21) * dt * .025
    body.velocity.multiplyScalar(Math.exp(-dt * .036))
    this.euler.set(body.spin.x * dt, body.spin.y * dt, body.spin.z * dt)
    this.rotation.multiply(this.increment.setFromEuler(this.euler)).normalize()
    this.position.copy(body.offset).applyQuaternion(this.rotation).negate().add(this.center)
    this.writePose(object, this.position, this.rotation)
  }

  private captureReturn(entry: Floatable, body: Body) {
    entry.object.getWorldPosition(body.startPosition)
    entry.object.getWorldQuaternion(body.startRotation)
    body.returnAt = this.returnTime
  }

  private restore(entry: Floatable, body: Body) {
    const t = this.returnTime >= duration ? 1 : (this.returnTime - body.returnAt) / (duration - body.returnAt)
    const amount = T.MathUtils.smoothstep(t, 0, .86)
    this.position.lerpVectors(body.startPosition, entry.homePosition, amount)
    this.position.y += Math.sin(Math.PI * T.MathUtils.smoothstep(t, .86, 1)) * (t < 1 ? .039 : 0)
    this.rotation.slerpQuaternions(body.startRotation, entry.homeRotation, amount)
    this.writePose(entry.object, this.position, this.rotation)
  }

  private writePose(object: T.Object3D, position: T.Vector3, rotation: T.Quaternion) {
    const parent = object.parent
    if (parent) {
      object.position.copy(parent.worldToLocal(position))
      parent.getWorldQuaternion(this.parentRotation).invert()
      object.quaternion.multiplyQuaternions(this.parentRotation, rotation)
    } else {
      object.position.copy(position)
      object.quaternion.copy(rotation)
    }
  }
}
