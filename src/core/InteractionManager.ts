import * as T from 'three'
import { GaussianFX } from '../effects/GaussianFX'
import { buildBlindBoxToy } from '../scene/BlindBoxToys'
import type { Sound } from './AudioFX'
import type { MobileViewport } from './MobileViewport'

const prompts = {
  'gift-box': '点击拆开盲盒',
  bauble: '点击把彩球点炸成爱心',
  'christmas-tree': '点击摇晃圣诞树',
  blanket: '点击掀开被子',
  drawer: '点击拉开抽屉',
  toy: '点击逗一逗小手办',
  hologram: '点击开启/关闭全舱极光投影',
  'santa-badge': '点击呼叫深空圣诞雪橇',
  gramophone: '点击播放/切歌复古留声机',
  'warp-lever': '点击或按 V 启动曲速跃迁',
  'privacy-switch': '点击或按 B 切换休眠防爆闸与窗帘',
  'viewport-window': '点击舷窗许愿流星雨',
  'cocoa-mug': '点击热可可杯',
  'cocoa-droplet': '点击分裂热可可液珠',
  'desk-lamp': '点击切换舱内灯光氛围',
  'airlock-door': '点击开启/关闭航行日志终端',
  'polaroid-photo': '点击查看太空拍立得',
  'christmas-card': '点击定制专属圣诞贺卡',
}
export type HiddenAction = Exclude<keyof typeof prompts, 'gift-box' | 'bauble' | 'christmas-tree' | 'blanket' | 'drawer' | 'toy'>
type Kind = keyof typeof prompts
type Tween = (dt: number) => boolean

export interface Floatable {
  object: T.Object3D
  homePosition: T.Vector3
  homeRotation: T.Quaternion
  centerOffset: T.Vector3
  radius: number
}

export class InteractionManager {
  readonly dynamicFloatables: Floatable[] = []
  private readonly ray = new T.Raycaster()
  private readonly pointer = new T.Vector2()
  private readonly hits: T.Intersection[] = []
  private readonly animations = new Set<Tween>()
  private readonly busy = new Set<T.Object3D>()
  private readonly opened = new Set<T.Object3D>()
  private readonly toys: { root: T.Group; figure: T.Group; time: number }[] = []
  private celebrateAt?: number
  private readonly loose = new T.Group()
  private readonly initial: Floatable[] = []
  private readonly poses: { object: T.Object3D; parent: T.Object3D; position: T.Vector3; rotation: T.Quaternion }[] = []
  private readonly toyCache = new Map<number, ReturnType<typeof buildBlindBoxToy>>()
  private readonly card: T.Mesh<T.PlaneGeometry, T.MeshStandardMaterial>
  private readonly cardMaterial: T.MeshStandardMaterial
  private readonly cardLight: T.PointLight
  private cardReveal = 0
  private clock = 0
  private pointerKnown = false
  private hoverAge = 0
  private treeEnergy = 0
  private treeTime = 0

  constructor(
    private readonly camera: T.Camera,
    private readonly canvas: HTMLCanvasElement,
    private readonly furniture: T.Group,
    private readonly cabin: T.Group,
    private readonly effects: GaussianFX,
    private readonly onHint: (hint: string, locked: boolean) => void,
    private readonly isWeightless: () => boolean,
    private readonly play: (sound: Sound) => void,
    private readonly hiddenAction: (kind: HiddenAction, target:T.Object3D) => void,
    private readonly onCollectionCelebration: () => void,
    private readonly viewport: MobileViewport,
  ) {
    this.ray.far = 14
    this.loose.name = 'ReleasedChristmasObjects'
    furniture.add(this.loose)
    this.card = furniture.getObjectByName('HiddenChristmasCard') as typeof this.card
    this.cardMaterial = this.card.material
    this.cardLight = furniture.getObjectByName('ChristmasCardLight') as T.PointLight
    furniture.updateWorldMatrix(true, true)
    furniture.traverse(object => {
      const kind = this.kind(object)
      if (kind === 'gift-box' || kind === 'bauble' || object.name === 'ChristmasMug' ||
          object.name === 'HolographicStarChart') this.initial.push(this.register(object))
      else if (!object.userData.detachable && kind !== 'drawer') return
      this.poses.push({ object, parent: object.parent!, position: object.position.clone(), rotation: object.quaternion.clone() })
    })
    canvas.addEventListener('pointermove', event => this.setPointer(event))
    canvas.addEventListener('pointerleave', () => { this.pointerKnown = false })
    document.addEventListener('pointerlockchange', () => {
      this.pointerKnown = false
      this.hoverAge = 1
    })
  }

  activate(event: PointerEvent) {
    this.setPointer(event)
    const target = this.pick()
    if (!target) return false
    if (this.busy.has(target)) return true
    const kind = this.kind(target)
    switch (kind) {
      case 'gift-box': this.openGift(target); break
      case 'bauble':
        this.hide(target)
        this.effects.triggerHeartBurst(target.getWorldPosition(new T.Vector3()))
        this.play('heart')
        break
      case 'christmas-tree': this.shakeTree(target); break
      case 'blanket': this.moveBlanket(target); break
      case 'drawer': this.moveDrawer(target); break
      case 'toy': this.hop(target, false); break
      default: if(kind)this.hiddenAction(kind,target); break
    }
    return true
  }

  get collected() { return this.toys.length }

  reset() {
    this.animations.clear()
    this.busy.clear()
    this.opened.clear()
    this.treeEnergy = 0
    this.furniture.getObjectByName('ChristmasTree')!.rotation.set(0, 0, 0)
    for (const { object, parent, position, rotation } of this.poses) {
      if (object.parent !== parent) parent.add(object)
      object.position.copy(position)
      object.quaternion.copy(rotation)
      object.visible = true
      if (this.kind(object) === 'gift-box') this.resetWrapping(object.children[0])
    }
    this.loose.clear()
    this.toys.length = 0
    this.celebrateAt = undefined
    this.dynamicFloatables.splice(0, this.dynamicFloatables.length, ...this.initial)
    this.foldBlanket(this.furniture.getObjectByName('BedBlanket')!, 0)
    this.updateCard()
    this.effects.clear()
    this.hoverAge = 1
  }

  update(dt: number) {
    this.clock += dt
    if (this.cardReveal > 0) this.updateCard()
    for (const animation of this.animations) {
      if (animation(dt)) this.animations.delete(animation)
    }
    for (const toy of this.toys) {
      toy.time += dt
      toy.figure.rotation.z = 0.036 * Math.sin(toy.time * 2.1)
      toy.figure.scale.y = 1 + 0.018 * Math.sin(toy.time * 3.2)
    }
    if (this.celebrateAt !== undefined && this.clock >= this.celebrateAt &&
        this.toys.every(({ root }) => !this.busy.has(root))) this.celebrate()
    const tree = this.furniture.getObjectByName('ChristmasTree')
    if (tree && this.treeEnergy > 0) {
      this.treeTime += dt
      this.treeEnergy *= Math.exp(-dt * 4.1)
      tree.rotation.z = Math.sin(this.treeTime * 19) * this.treeEnergy
      tree.rotation.x = Math.sin(this.treeTime * 15) * this.treeEnergy * 0.51
      if (this.treeEnergy < 0.001) {
        tree.rotation.set(0, 0, 0)
        this.treeEnergy = 0
      }
    }

    this.hoverAge += dt
    if (this.hoverAge < 1 / 24) return
    this.hoverAge = 0
    const locked = document.pointerLockElement === this.canvas
    const target = this.pick()
    const kind = target && this.kind(target)
    let label: string = kind && target && !this.busy.has(target) ? prompts[kind] : ''
    if (target && label && this.opened.has(target)) {
      if (kind === 'blanket') label = '点击盖回被子'
      if (kind === 'drawer') label = '点击推回抽屉'
    }
    this.onHint(label, locked)
  }

  private kind(object: T.Object3D): Kind | undefined {
    const value: unknown = object.userData.interactable
    return typeof value === 'string' && Object.hasOwn(prompts, value) ? value as Kind : undefined
  }

  private setPointer(event: PointerEvent) {
    const { x, y, width, height } = this.viewport.point(event,this.canvas.getBoundingClientRect())
    this.pointerKnown = width > 0 && height > 0 && x >= 0 && x <= width && y >= 0 && y <= height
    if (this.pointerKnown) this.pointer.set(x / width * 2 - 1, 1 - y / height * 2)
  }

  private pick() {
    const locked = document.pointerLockElement === this.canvas
    if (!locked && !this.pointerKnown) return undefined
    // Cabinet geometry occludes the interior from EVA.
    if (Math.abs(this.camera.position.x) >= 3 || Math.abs(this.camera.position.z) >= 4 ||
        this.camera.position.y < 0 || this.camera.position.y > 3.4) return undefined
    this.camera.updateMatrixWorld()
    this.furniture.updateWorldMatrix(true, true)
    this.ray.setFromCamera(locked ? this.pointerCenter : this.pointer, this.camera)
    this.hits.length = 0
    this.cabin.updateWorldMatrix(true, true)
    this.ray.intersectObjects([this.furniture,this.cabin], true, this.hits)
    let viewport:T.Object3D|undefined
    for (const hit of this.hits) {
      let target: T.Object3D | undefined
      let visible = true
      for (let node: T.Object3D | null = hit.object; node && node !== this.furniture; node = node.parent) {
        if (!node.visible) visible = false
        const kind = this.kind(node)
        const drawerItem=kind==='santa-badge'||kind==='polaroid-photo'
        if (!target && kind && (!drawerItem || (node.parent && this.opened.has(node.parent))) &&
            (kind!=='christmas-card'||this.cardReveal>.82)) target = node
      }
      if (!visible) continue
      if (target&&this.kind(target)==='viewport-window') {
        viewport ??= target
        continue
      }
      if(target)return target
      const material=hit.object instanceof T.Mesh ? hit.object.material : undefined
      if(!material || (!Array.isArray(material)&&material.transparent&&!material.depthWrite))continue
      return viewport
    }
    return viewport
  }

  private readonly pointerCenter = new T.Vector2()

  private register(object: T.Object3D) {
    const bounds = new T.Box3().setFromObject(object, true)
    const homePosition = object.getWorldPosition(new T.Vector3())
    const homeRotation = object.getWorldQuaternion(new T.Quaternion())
    const centerOffset = bounds.getCenter(new T.Vector3()).sub(homePosition)
      .applyQuaternion(homeRotation.clone().invert())
    const padding = this.kind(object) === 'toy' ? .13 : this.kind(object) === 'gift-box' ? .07 : .016
    const record = { object, homePosition, homeRotation, centerOffset,
      radius: bounds.getSize(new T.Vector3()).length() * .5 + padding }
    this.dynamicFloatables.push(record)
    return record
  }

  private hide(object: T.Object3D) {
    object.visible = false
    const index = this.dynamicFloatables.findIndex(entry => entry.object === object)
    if (index >= 0) this.dynamicFloatables.splice(index, 1)
  }

  private animate(object: T.Object3D, duration: number, frame: (t: number) => void, done?: () => void) {
    this.busy.add(object)
    let elapsed = 0
    this.animations.add(dt => {
      elapsed += dt
      const t = Math.min(1, elapsed / duration)
      frame(t)
      if (t < 1) return false
      this.busy.delete(object)
      done?.()
      return true
    })
  }

  private openGift(box: T.Object3D) {
    const wrapping = box.children[0]
    const home = this.dynamicFloatables.find(entry => entry.object === box)!
    this.animate(box, 0.25, t => {
      wrapping.position.x = Math.sin(t * Math.PI * 12) * 0.035 * t
      wrapping.rotation.y = Math.sin(t * Math.PI * 8) * 0.17 * t
      wrapping.scale.setScalar(1 + t * 0.19)
    }, () => {
      this.resetWrapping(wrapping)
      const origin = box.getWorldPosition(new T.Vector3())
      const index = Number(box.userData.boxIndex)
      const toy = this.toyCache.get(index) ?? buildBlindBoxToy(index)
      this.toyCache.set(index, toy)
      const { root, motion, figure } = toy
      motion.position.set(0, 0, 0)
      motion.rotation.set(0, 0, 0)
      motion.scale.setScalar(1)
      figure.rotation.set(0, 0, 0)
      figure.scale.setScalar(1)
      root.position.copy(this.loose.worldToLocal(origin.clone()))
      root.position.y += index === 3 ? 0 : 0.01
      const bearing = this.camera.position.clone().sub(origin)
      root.rotation.set(0, Math.atan2(bearing.x, bearing.z), 0)
      this.loose.add(root)
      this.toys.push({ root, figure, time: index * 0.83 })
      const record = this.register(root)
      record.homePosition.copy(home.homePosition)
      record.homePosition.y += index === 3 ? 0 : .01
      this.play('gift')
      this.hide(box)
      this.effects.triggerGiftExplosion(origin.add(new T.Vector3(0, 0.21, 0)))
      const completesSet = this.toys.length === 4
      this.hop(root, true, completesSet ? () => { this.celebrateAt = this.clock + .5 } : undefined)
    })
  }

  private resetWrapping(wrapping: T.Object3D) {
    wrapping.position.x = 0
    wrapping.rotation.y = 0
    wrapping.scale.setScalar(1)
  }

  private hop(toy: T.Object3D, reveal: boolean, done?: () => void) {
    const motion = toy.children[0]
    const bearing = motion.rotation.y
    if (!reveal) this.play('toy')
    if (reveal) motion.scale.setScalar(0.08)
    this.animate(toy, reveal ? 0.85 : 0.66, t => {
      motion.position.y = (this.isWeightless() ? .10 : reveal ? .42 : .27) * Math.sin(Math.PI * t)
      motion.rotation.y = bearing + (reveal ? 0.28 * Math.sin(t * Math.PI * 2) : Math.PI * 2 * smooth(t))
      if (reveal) {
        const grow = 1 - Math.exp(-8 * t) * Math.cos(t * 15)
        motion.scale.setScalar(t === 1 ? 1 : Math.max(0.08, grow))
      }
    }, () => {
      motion.position.y = 0
      motion.rotation.y = bearing
      done?.()
    })
  }

  private celebrate() {
    this.celebrateAt = undefined
    const center = new T.Vector3(0, .65, -.85)
    const facing = center.lerp(this.camera.position, .35)
    for (const { root } of this.toys) {
      const direction = root.worldToLocal(facing.clone())
      const motion = root.children[0]
      const start = motion.rotation.y
      const yaw = Math.atan2(direction.x, direction.z)
      const turn = Math.atan2(Math.sin(yaw-start), Math.cos(yaw-start))
      this.animate(root, 1.84, t => {
        const hops = T.MathUtils.clamp((t-.16)/.84,0,1)
        const swell = Math.sin(hops*Math.PI*2)
        motion.position.y = Math.abs(swell) * (this.isWeightless() ? .11 : .28)
        motion.rotation.y = start + turn*smooth(Math.min(1,t/.16)) + Math.PI*4*hops
      }, () => {
        motion.position.y = 0
        motion.rotation.y = yaw
      })
    }
    this.effects.triggerCelebration(new T.Vector3(0,1.69,-1.42))
    this.play('celebrate')
    this.onCollectionCelebration()
  }

  private shakeTree(tree: T.Object3D) {
    this.play('tree')
    this.treeEnergy = 0.16
    this.treeTime = 0
    this.effects.triggerStarDust(tree.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 1.25, 0.2)))
    const ornaments = tree.getObjectByName('ornamentsGroup')!
    const available = ornaments.children.filter(object => object.userData.detachable === true)
    const count = Math.min(available.length, 2 + Number(Math.random() > 0.5))
    for (let i = 0; i < count; i++) {
      const [ornament] = available.splice(Math.floor(Math.random() * available.length), 1)
      this.loose.attach(ornament)
      this.drop(ornament, tree)
    }
  }

  private drop(ornament: T.Object3D, tree: T.Object3D) {
    const record = this.register(ornament)
    const start = ornament.position.clone()
    const angle = Math.atan2(start.z - tree.position.z, start.x - tree.position.x) + (Math.random() - 0.5) * 0.6
    const dx = Math.cos(angle) * 0.56, dz = Math.sin(angle) * 0.56
    const size = Number(ornament.userData.restRadius ?? 0.06)
    const endX = T.MathUtils.clamp(start.x + dx, -2.8, 2.8)
    const endZ = T.MathUtils.clamp(start.z + dz, -3.84, 3.84)
    const ground = Math.abs(endX) < 1.6 && endZ >= -2.4 && endZ <= 0 ? 0.01 : 0
    const floor = size + ground
    const fall = Math.sqrt(2 * Math.max(0, start.y - floor) / 9.8)
    const rebound = [0.095, 0.031]
    const durations = rebound.map(height => 2 * Math.sqrt(2 * height / 9.8))
    const land = fall + durations[0] + durations[1]
    const roll = 0.52
    const settled = 1 - Math.exp(-(land + roll) * 1.9)
    const bottom = new T.Box3().setFromObject(ornament, true).min.y - start.y
    record.homePosition.set(T.MathUtils.clamp(start.x + dx * settled, -2.8, 2.8), ground - bottom,
      T.MathUtils.clamp(start.z + dz * settled, -3.84, 3.84))
    let time = 0
    this.animations.add(dt => {
      if (this.isWeightless()) return true
      time = Math.min(land + roll, time + dt)
      const travel = 1 - Math.exp(-time * 1.9)
      ornament.position.x = T.MathUtils.clamp(start.x + dx * travel, -2.8, 2.8)
      ornament.position.z = T.MathUtils.clamp(start.z + dz * travel, -3.84, 3.84)
      if (time < fall) {
        ornament.position.y = start.y - 4.9 * time * time
      } else {
        let since = time - fall
        let height = 0
        for (let i = 0; i < rebound.length; i++) {
          if (since <= durations[i]) {
            const phase = since / durations[i]
            height = 4 * rebound[i] * phase * (1 - phase)
            break
          }
          since -= durations[i]
        }
        ornament.position.y = floor + height
      }
      ornament.rotation.x += dx * dt * 5 * (1 - time / (land + roll))
      ornament.rotation.z += dz * dt * 5 * (1 - time / (land + roll))
      if (time < land + roll) return false
      ornament.position.y += ground - new T.Box3().setFromObject(ornament, true).min.y
      ornament.getWorldPosition(record.homePosition)
      ornament.getWorldQuaternion(record.homeRotation)
      return true
    })
  }

  private moveBlanket(blanket: T.Object3D) {
    const opening = !this.opened.has(blanket)
    this.play('blanket')
    if (opening) this.effects.triggerStarDust(this.card.getWorldPosition(new T.Vector3()).add(new T.Vector3(0, 0.17, 0)))
    this.animate(blanket, 0.63, t => {
      this.foldBlanket(blanket, opening ? smooth(t) : 1 - smooth(t))
      this.updateCard()
    }, () => this.setOpened(blanket, opening))
  }

  private foldBlanket(blanket: T.Object3D, u: number) {
    const fabric = blanket.children[0] as T.Mesh<T.BufferGeometry>
    const points = fabric.geometry.attributes.position
    const original = (blanket.userData.originalCloth ??= new Float32Array(points.array)) as Float32Array
    for (let i = 0; i < points.count; i++) {
      const k = i * 3, edge = (original[k + 2] + 0.39) / 0.78
      const fold = Math.sin(edge * Math.PI * 3) * 0.035 * u
      points.setXYZ(i, original[k], original[k + 1] + edge * (Math.sin(u * Math.PI) * 0.17 + u * 0.051) + fold,
        -0.39 + (original[k + 2] + 0.39) * (1 - u * 0.72))
    }
    points.needsUpdate = true
    fabric.geometry.computeVertexNormals()
    fabric.geometry.computeBoundingSphere()
    this.cardReveal = T.MathUtils.smoothstep(u, .42, 1)
  }

  private updateCard() {
    const rise = this.cardReveal
    this.card.position.y = .724 + rise * (.125 + Math.sin(this.clock * 2.7) * .012)
    this.card.rotation.x = -Math.PI / 2 + rise * .53
    this.cardLight.position.y = this.card.position.y + .07
    this.cardLight.intensity = rise * (.14 + Math.sin(this.clock * 2.7) * .02)
    this.cardMaterial.emissiveIntensity = rise * .28
  }

  private moveDrawer(drawer: T.Object3D) {
    this.play('drawer')
    const opening = !this.opened.has(drawer)
    const origin = new T.Vector3().fromArray(drawer.userData.closedPosition)
    const offset = new T.Vector3().fromArray(drawer.userData.openDirection).multiplyScalar(drawer.userData.travel)
    this.animate(drawer, 0.47, t => {
      drawer.position.copy(origin).addScaledVector(offset, opening ? smooth(t) : 1 - smooth(t))
    }, () => {
      this.setOpened(drawer, opening)
      if (opening) this.effects.triggerStarDust(drawer.getWorldPosition(new T.Vector3()).add(new T.Vector3(0.21, 0.18, 0)))
    })
  }

  private setOpened(object: T.Object3D, open: boolean) {
    if (open) this.opened.add(object)
    else this.opened.delete(object)
  }
}

function smooth(t: number) {
  return t * t * (3 - 2 * t)
}
