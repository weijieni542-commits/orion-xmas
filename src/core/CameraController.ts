import * as THREE from 'three'
import type { MobileViewport } from './MobileViewport'

export type CameraMode = 'cabin' | 'eva' | 'returning'

const spawn = new THREE.Vector3(0, 1.6, 2.5)
const focus = new THREE.Vector3(0, 1.5, -4)
const windowExit = new THREE.Vector3(0, 1.6, -4.5)
const cabinSideLimit = 2.38
const viewpoints = [
  [[0,1.6,2.5],[0,1.5,-4]],
  [[-.02,1.54,.34],[-1.65,1.04,-2.25]],
  [[.64,1.49,1.86],[-2.03,1.00,1.79]],
  [[.29,1.47,1.77],[1.83,.86,-.48]],
  [[10.8,5.9,12.4],[.1,1.6,-5.2]],
] as const
const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])

export class CameraController {
  private readonly held = new Set<string>()
  private readonly angles = new THREE.Euler(0, 0, 0, 'YXZ')
  private readonly forward = new THREE.Vector3()
  private readonly right = new THREE.Vector3()
  private readonly touchLook = new THREE.Vector2()
  private readonly motion = new THREE.Vector3()
  private readonly returnFrom = new THREE.Vector3()
  private readonly returnFacing = new THREE.Quaternion()
  private readonly homeFacing = new THREE.Quaternion()
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  private drag: { id: number; x: number; y: number; distance: number; startedAt: number } | undefined
  private returnTime = 0
  private travel?: { from: THREE.Vector3; rotation: THREE.Quaternion; target: THREE.PerspectiveCamera; time: number; duration?: number; path?: THREE.CurvePath<THREE.Vector3> }
  private suspended = false
  private readonly touch = new THREE.Vector3()
  private mode: CameraMode = 'cabin'

  constructor(
    private readonly camera: THREE.PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly onMode: (mode: CameraMode) => void,
    private readonly canStandAt: (x: number, z: number) => boolean,
    private readonly activate: (event: PointerEvent) => boolean,
    private readonly openViewport: (action: () => void) => void,
    private readonly viewport: MobileViewport,
    private readonly onTouchRotation: (radians: number) => void,
  ) {
    camera.position.copy(spawn)
    camera.lookAt(focus)
    this.homeFacing.copy(camera.quaternion)
    this.angles.setFromQuaternion(camera.quaternion)

    window.addEventListener('keydown', (event) => {
      if (this.suspended || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.code === 'KeyF' && !event.repeat) this.toggle()
      if (movementKeys.has(event.code)) {
        event.preventDefault()
        this.held.add(event.code)
      }
    })
    window.addEventListener('keyup', (event) => this.held.delete(event.code))
    window.addEventListener('blur', () => this.clearInput())
    document.addEventListener('visibilitychange', () => this.clearInput())
    if(viewport.mobile)window.addEventListener('resize',()=>this.clearInput())

    canvas.addEventListener('pointerdown', (event) => {
      if (this.suspended || this.travel || !event.isPrimary || event.button !== 0 || document.pointerLockElement === canvas) return
      const {x,y}=viewport.point(event,canvas.getBoundingClientRect())
      this.drag = { id: event.pointerId, x, y, distance: 0, startedAt: event.timeStamp }
      canvas.setPointerCapture(event.pointerId)
    })
    canvas.addEventListener('pointermove', (event) => {
      if (this.suspended || this.travel) return
      if (document.pointerLockElement === canvas) {
        if(viewport.rotated)this.look(event.movementY,-event.movementX)
        else this.look(event.movementX,event.movementY)
      } else if (this.drag?.id === event.pointerId) {
        const {x,y}=viewport.point(event,canvas.getBoundingClientRect())
        const dx = x - this.drag.x
        const dy = y - this.drag.y
        this.drag.x = x
        this.drag.y = y
        this.drag.distance += Math.hypot(dx, dy)
        if (this.drag.distance > 4) {
          if(viewport.mobile&&event.pointerType==='touch'){
            this.touchLook.x+=dx*2.2
            this.touchLook.y+=dy*2.2
          }else this.look(dx,dy)
        }
      }
    })
    canvas.addEventListener('pointerup', (event) => {
      if (this.suspended || this.travel || !event.isPrimary || event.button !== 0 || this.mode === 'returning') return
      if (document.pointerLockElement === canvas) {
        this.activate(event)
        return
      }
      const drag = this.drag
      if (drag?.id !== event.pointerId) return
      this.drag = undefined
      const {x,y}=viewport.point(event,canvas.getBoundingClientRect())
      if (event.timeStamp - drag.startedAt > 550 || drag.distance > 4 || Math.hypot(x - drag.x, y - drag.y) > 4) return
      if (!this.activate(event) && event.pointerType === 'mouse') this.lockPointer()
    })
    canvas.addEventListener('lostpointercapture', () => { this.drag = undefined })
  }

  get currentMode() { return this.mode }

  suspend(value: boolean) {
    this.suspended = value
    this.clearInput()
    if (value && document.pointerLockElement) document.exitPointerLock()
  }

  private clearInput() {
    this.held.clear()
    this.drag = undefined
    this.touch.set(0,0,0)
    this.touchLook.set(0,0)
  }

  setTouch(x:number, z:number) { this.touch.x=x; this.touch.z=z }
  setElevation(y:number) { this.touch.y=y }

  viewpoint(index:number) {
    if (this.suspended || !viewpoints[index]) return
    const [a,b]=viewpoints[index]
    const target = new THREE.PerspectiveCamera()
    target.position.set(a[0],a[1],a[2])
    target.lookAt(b[0],b[1],b[2])
    if(index===2&&this.camera.aspect<.78)target.lookAt(-2.05,1.04,2.31)
    if(index===4&&this.camera.aspect<.78){target.position.set(5.8,8.3,28.3);target.lookAt(-1,1.0,-2.6)}
    if(index===4 && this.mode==='cabin'){
      this.openViewport(()=>{if(!this.suspended)this.depart(target)})
      return
    }
    this.clearInput()
    this.setMode(index===4?'eva':'cabin')
    this.travel={from:this.camera.position.clone(),rotation:this.camera.quaternion.clone(),target,time:this.reducedMotion.matches ? .9 : 0}
  }

  toggle() {
    if (this.suspended) return
    if (this.mode === 'returning') return
    if (this.mode === 'cabin') {
      this.viewpoint(4)
      return
    }
    if(this.travel?.path)return
    this.travel=undefined
    this.returnFrom.copy(this.camera.position)
    this.returnFacing.copy(this.camera.quaternion)
    this.returnTime = 0
    this.setMode('returning')
    if (this.reducedMotion.matches) this.finishReturn()
  }

  private depart(target: THREE.PerspectiveCamera) {
    const from=this.camera.position.clone()
    const path=new THREE.CurvePath<THREE.Vector3>()
    const staging=new THREE.Vector3(0,1.6,-3.15)
    if(from.distanceToSquared(staging)>.001)path.add(new THREE.LineCurve3(from,staging))
    path.add(new THREE.LineCurve3(staging,windowExit))
    const bowClear=new THREE.Vector3(0,1.6,-7.1)
    path.add(new THREE.LineCurve3(windowExit,bowClear))
    path.add(new THREE.CatmullRomCurve3([bowClear,new THREE.Vector3(5.3,4.5,-8.5),
      new THREE.Vector3(8.6,5.5,1.0),target.position]))
    this.clearInput()
    this.setMode('eva')
    this.travel={from,rotation:this.camera.quaternion.clone(),target,time:0,path,
      duration:this.reducedMotion.matches?.65:3.1}
  }

  update(dt: number) {
    const { camera } = this
    if (this.suspended) return
    if(this.travel){
      const travel=this.travel
      const duration=travel.duration??.9
      travel.time=Math.min(duration,travel.time+dt)
      const t=THREE.MathUtils.smoothstep(travel.time,0,duration)
      if(travel.path){
        travel.path.getPoint(t,camera.position)
        const throughWindow=THREE.MathUtils.smoothstep(travel.time,0,duration*.30)
        const outward=THREE.MathUtils.smoothstep(t, .37, .82)
        camera.quaternion.slerpQuaternions(travel.rotation,this.homeFacing,throughWindow)
        camera.quaternion.slerp(travel.target.quaternion,outward)
      }else{
        camera.position.lerpVectors(travel.from,travel.target.position,t)
        camera.quaternion.slerpQuaternions(travel.rotation,travel.target.quaternion,t)
      }
      this.angles.setFromQuaternion(camera.quaternion)
      if(travel.time>=duration)this.travel=undefined
      return
    }
    if (this.mode === 'returning') {
      this.returnTime = Math.min(1, this.returnTime + dt / 1.15)
      const t = THREE.MathUtils.smoothstep(this.returnTime, 0, 1)
      camera.position.lerpVectors(this.returnFrom, spawn, t)
      camera.quaternion.slerpQuaternions(this.returnFacing, this.homeFacing, t)
      if (this.returnTime === 1) this.finishReturn()
      return
    }

    if(this.touchLook.lengthSq()>.0001){
      const fraction=1-Math.exp(-30*dt)
      const {x,y}=this.angles
      this.look(this.touchLook.x*fraction,this.touchLook.y*fraction)
      this.onTouchRotation(Math.hypot(this.angles.x-x,this.angles.y-y))
      this.touchLook.multiplyScalar(1-fraction)
    }

    const axis = (positive: string, negative: string) =>
      Number(this.held.has(positive)) - Number(this.held.has(negative))
    this.look(axis('ArrowRight', 'ArrowLeft') * dt * 620, axis('ArrowDown', 'ArrowUp') * dt * 620)
    const eva = this.mode === 'eva'
    camera.getWorldDirection(this.forward)
    if (!eva) this.forward.setY(0).normalize()
    this.right.set(-this.forward.z, 0, this.forward.x).normalize()
    this.motion.copy(this.forward).multiplyScalar(axis('KeyW', 'KeyS')+this.touch.z)
    this.motion.addScaledVector(this.right, axis('KeyD', 'KeyA')+this.touch.x)
    if (eva) this.motion.y += axis('KeyE', 'KeyQ')+this.touch.y
    if (this.motion.lengthSq() > 1) this.motion.normalize()
    if (eva) {
      camera.position.addScaledVector(this.motion, dt * 7.5)
      return
    }

    const position = camera.position
    const nextX = THREE.MathUtils.clamp(position.x + this.motion.x * dt * 2.45, -cabinSideLimit, cabinSideLimit)
    if (this.hasCabinClearance(nextX, position.z)) position.x = nextX
    const nextZ = THREE.MathUtils.clamp(position.z + this.motion.z * dt * 2.45, -3.67, 3.67)
    if (this.hasCabinClearance(position.x, nextZ)) position.z = nextZ
  }

  private hasCabinClearance(x: number, z: number) {
    // Leave space in front of the rear hatch and its projecting wreath.
    return (z <= 3.22 || Math.abs(x) >= 1.27) && this.canStandAt(x, z)
  }

  private async lockPointer() {
    try {
      await this.canvas.requestPointerLock?.()
    } catch {
      // Drag remains available when the browser denies pointer lock.
    }
  }

  private look(dx: number, dy: number) {
    if (!(dx || dy) || this.mode === 'returning') return
    this.angles.y -= dx * 0.0025
    this.angles.x = THREE.MathUtils.clamp(this.angles.x - dy * 0.0025, -1.5, 1.5)
    this.camera.quaternion.setFromEuler(this.angles)
  }

  private finishReturn() {
    this.camera.position.copy(spawn)
    this.camera.quaternion.copy(this.homeFacing)
    this.angles.setFromQuaternion(this.homeFacing)
    this.held.clear()
    this.setMode('cabin')
  }

  private setMode(mode: CameraMode) {
    this.mode = mode
    this.onMode(mode)
  }
}
