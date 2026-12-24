import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { DynamicResolution } from './DynamicResolution'

class MobileBloomPass extends UnrealBloomPass {
  override setSize(width:number,height:number) {
    super.setSize(Math.max(2,Math.round(width*.5)),Math.max(2,Math.round(height*.5)))
  }
}

class MobileAntialiasPass extends ShaderPass {
  constructor() { super(FXAAShader) }

  override setSize(width:number,height:number) {
    this.uniforms.resolution.value.set(1 / width, 1 / height)
  }
}

export class SceneManager {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(62, 1, 0.04, 1500)
  readonly renderer = new THREE.WebGLRenderer({ antialias: true })

  private readonly composer: EffectComposer
  private readonly spatialBlur = new ShaderPass({
    uniforms:{tDiffuse:{value:null},amount:{value:0},source:{value:new THREE.Vector2(.5,.52)}},
    vertexShader:`varying vec2 v;void main(){ v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`
      uniform sampler2D tDiffuse;uniform float amount;uniform vec2 source; varying vec2 v;
      void main(){
        vec2 axis=v-source;
        float envelope=1.-smoothstep(.20,.405,length(axis*vec2(1.31,1.32)));
        vec2 delta=axis*.035*amount*envelope;
        vec4 a=texture2D(tDiffuse,v);
        vec4 b=texture2D(tDiffuse,v-delta*.7)*.29+texture2D(tDiffuse,v-delta*1.55)*.26
          +texture2D(tDiffuse,v+delta*.85)*.25+texture2D(tDiffuse,v+delta*1.8)*.20;
        gl_FragColor=mix(a,b,.79*envelope*amount);
      }`,
  })
  private readonly viewportCenter = new THREE.Vector3()
  private readonly bloom: UnrealBloomPass
  private readonly resolution?: DynamicResolution
  private renderRatio: number
  private environmentTarget?: THREE.WebGLRenderTarget
  private readonly scanSurface = new THREE.MeshBasicMaterial({
    color: 0x104765, side: THREE.DoubleSide, transparent: true, opacity: .27,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2,
  })
  private readonly scanLines = new THREE.LineBasicMaterial({
    color: new THREE.Color(0x62d6ff).multiplyScalar(1.06), transparent: true, opacity: .71, depthWrite: false,
  })
  private readonly scanDetail = new THREE.MeshBasicMaterial({
    color: 0x4ba4d1, wireframe: true, transparent: true, opacity: .34,
  })
  private readonly scanEdges = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>()
  private readonly originalMaterials = new Map<THREE.Mesh, {
    material: THREE.Material | THREE.Material[]; edges?: THREE.LineSegments
  }>()
  private readonly warmBackground = new THREE.Color(0x030611)
  private readonly scanBackground = new THREE.Color(0x031225)
  private wireframe = false
  private readonly overhead: { light: THREE.Light; original: number; color: THREE.Color }[] = []
  private readonly hemisphere = new THREE.HemisphereLight(0xb3b7ce,0x60342b,.28)
  private readonly partyColors = [0xffbd77,0xff5556,0x58e5a1].map(c=>new THREE.Color(c))
  private readonly partyTint = new THREE.Color()
  private readonly renderRotation = new THREE.Quaternion()
  private readonly shake = new THREE.Quaternion()
  private readonly shakeEuler = new THREE.Euler()
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  private dimming = 0
  private nightMix = 0
  private partyMix = 0
  private warpAmount = 0
  private renderTime = 0

  constructor(private readonly container: HTMLElement, private readonly mobile: boolean) {
    const { renderer, scene } = this
    scene.background = this.warmBackground
    const maximum=Math.min(window.devicePixelRatio,mobile ? 2 : 1.5)
    this.renderRatio=maximum
    renderer.setPixelRatio(maximum)
    if(mobile)this.resolution=new DynamicResolution(maximum)
    const Bloom=mobile ? MobileBloomPass : UnrealBloomPass
    this.bloom=new Bloom(new THREE.Vector2(1, 1), .32, .35, .94)
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.04
    renderer.shadowMap.enabled = true
    renderer.shadowMap.autoUpdate = false
    renderer.shadowMap.needsUpdate = true
    renderer.shadowMap.type = THREE.PCFShadowMap
    renderer.domElement.setAttribute('aria-label', '可漫游的深空生活舱')
    renderer.domElement.tabIndex = -1
    container.append(renderer.domElement)

    const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: mobile ? 0 : 4 })
    this.composer = new EffectComposer(renderer, target)
    this.composer.setPixelRatio(renderer.getPixelRatio())
    this.composer.addPass(new RenderPass(scene, this.camera))
    this.spatialBlur.enabled=false
    this.composer.addPass(this.spatialBlur)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    if(mobile)this.composer.addPass(new MobileAntialiasPass())

    this.buildEnvironment()
    scene.environmentIntensity = .20
    scene.add(this.hemisphere)
    const exterior = new THREE.DirectionalLight(0xa5c8ff, .68)
    exterior.position.set(-8, 7, -13)
    scene.add(exterior)
    for (const z of [-2.2, 2.15]) {
      const fill = new THREE.PointLight(0xffad62, 4.2, 6.5, 2)
      fill.position.set(0, 2.93, z)
      scene.add(fill)
      this.overhead.push({ light: fill, original: fill.intensity, color: fill.color.clone() })
    }
    const key = new THREE.SpotLight(0xffc68e, 18, 8.4, .78, .71)
    key.position.set(-.94, 3.02, .19)
    key.target.position.set(-1.35, .45, -2.09)
    key.castShadow = true
    key.shadow.mapSize.setScalar(1024)
    key.shadow.normalBias = 0.025
    key.shadow.radius = 2
    key.shadow.bias = -0.0002
    scene.add(key, key.target)
    this.overhead.push({ light: key, original: key.intensity, color: key.color.clone() })
    const wallWash=new THREE.SpotLight(0xffaa62,19,5.6,.65,.81)
    wallWash.position.set(2.27,2.69,1.50);wallWash.target.position.set(2.07,.63,.20)
    scene.add(wallWash,wallWash.target)
    const overheadPool=new THREE.PointLight(0xffab6b,3.6,4.5,2)
    overheadPool.position.set(.41,2.58,-2.86);scene.add(overheadPool)

    new ResizeObserver(()=>this.syncViewport()).observe(container)
    this.syncViewport()
  }

  get scanning() { return this.wireframe }

  syncViewport() {
    const {clientWidth:width,clientHeight:height}=this.container
    if(!width||!height)return
    this.camera.aspect=width/height
    this.camera.updateProjectionMatrix()
    const canvas=this.renderer.domElement
    if(canvas.style.width===width+'px'&&canvas.style.height===height+'px')return
    this.renderer.setSize(width,height)
    this.composer.setSize(width,height)
    this.resolution?.reset()
  }

  private buildEnvironment() {
    const pmrem=new THREE.PMREMGenerator(this.renderer)
    const room=new RoomEnvironment()
    this.environmentTarget?.dispose()
    this.environmentTarget=pmrem.fromScene(room,.08)
    this.scene.environment=this.environmentTarget.texture
    room.dispose()
    pmrem.dispose()
  }

  dimOverhead(amount: number) {
    this.dimming=amount
  }

  updateAtmosphere(dt:number,time:number,mode:number,warp:number,blur:number) {
    this.renderTime=time
    this.warpAmount=this.reducedMotion.matches ? 0 : warp
    this.camera.updateMatrixWorld()
    this.viewportCenter.set(0,1.67,-4.07).project(this.camera)
    this.spatialBlur.enabled=!this.scanning&&!this.reducedMotion.matches&&blur>.01&&
      this.viewportCenter.z<1&&this.viewportCenter.z>-1&&Math.abs(this.viewportCenter.x)<1.4
    this.spatialBlur.uniforms.amount.value=blur
    this.spatialBlur.uniforms.source.value.set(this.viewportCenter.x*.5+.5,this.viewportCenter.y*.5+.5)
    this.bloom.strength=this.scanning?.30:.32+warp*.13
    const fov=62+this.warpAmount*14
    if(this.camera.fov!==fov){this.camera.fov=fov;this.camera.updateProjectionMatrix()}
    this.nightMix=THREE.MathUtils.damp(this.nightMix,mode===1?1:0,4,dt)
    this.partyMix=THREE.MathUtils.damp(this.partyMix,mode===2?1:0,4,dt)
    const phase=time*.27
    this.partyTint.copy(this.partyColors[Math.floor(phase)%3]).lerp(this.partyColors[(Math.floor(phase)+1)%3],phase%1)
    const brightness=(1-.33*this.dimming)*(1-.74*this.nightMix)*(1-warp*.28)*(1+this.partyMix*(.13*Math.sin(time*2)-.06))
    this.hemisphere.intensity=.28*(1-.74*this.nightMix)
    for(const {light,original,color} of this.overhead){
      light.intensity=original*brightness
      light.color.copy(color).lerp(this.partyTint,this.partyMix*.67)
    }
  }

  capture(target: CanvasRenderingContext2D,x:number,y:number,w:number,h:number) {
    this.renderFrame(0)
    target.drawImage(this.renderer.domElement,x,y,w,h)
  }

  private renderFrame(dt:number) {
    const camera=this.camera
    if(this.warpAmount>.001) {
      this.renderRotation.copy(camera.quaternion)
      this.shakeEuler.set(Math.sin(this.renderTime*36)*.004*this.warpAmount,
        Math.sin(this.renderTime*29)*.007*this.warpAmount, Math.cos(this.renderTime*33)*.004*this.warpAmount)
      camera.quaternion.multiply(this.shake.setFromEuler(this.shakeEuler))
    }
    this.composer.render(dt)
    if(this.warpAmount>.001){camera.quaternion.copy(this.renderRotation);camera.updateMatrixWorld()}
  }

  toggleWireframe() {
    this.wireframe = !this.wireframe
    this.scene.background = this.wireframe ? this.scanBackground : this.warmBackground
    this.bloom.strength = this.wireframe ? .30 : .35
    this.bloom.threshold = this.wireframe ? .94 : .9
    const nebula = this.scene.getObjectByName('DeepSpaceNebula')
    if (nebula) nebula.visible = !this.wireframe
    if (this.wireframe) this.scanMeshes()
    else {
      for (const [mesh, original] of this.originalMaterials) {
        mesh.material = original.material
        original.edges?.removeFromParent()
      }
      this.originalMaterials.clear()
    }
    return this.wireframe
  }

  private scanMeshes() {
    this.scene.traverse(object => {
      if (!(object instanceof THREE.Mesh) || this.originalMaterials.has(object) || object.name === 'DeepSpaceNebula') return
      const original = object.material
      // Keep glass, steam and shader-driven effects transparent during the scan.
      if (!Array.isArray(original) && original.transparent && !original.depthWrite) return
      if (original instanceof THREE.ShaderMaterial || object instanceof THREE.InstancedMesh ||
          object.parent?.name === 'BedBlanket') {
        this.originalMaterials.set(object, { material: original })
        object.material = this.scanDetail
        return
      }
      let geometry = this.scanEdges.get(object.geometry)
      if (!geometry) {
        geometry = new THREE.EdgesGeometry(object.geometry, 21)
        this.scanEdges.set(object.geometry, geometry)
      }
      const edges = new THREE.LineSegments(geometry, this.scanLines)
      edges.renderOrder = 2
      edges.raycast = () => {}
      this.originalMaterials.set(object, { material: original, edges })
      object.material = this.scanSurface
      object.add(edges)
    })
  }

  start(update: (dt: number) => void, reportRecovery: (active:boolean) => void, onReady: () => void) {
    let previous: number | undefined
    let contextLost=false
    let ready=false
    const frame=(now:number)=>{
      const elapsed = previous === undefined ? 0 : (now - previous) / 1000
      previous = now
      if(this.resolution){
        const next=this.resolution.sample(elapsed,this.renderRatio)
        if(next!==this.renderRatio){
          this.renderRatio=next
          this.renderer.setPixelRatio(next)
          this.composer.setPixelRatio(next)
        }
      }
      const dt=Math.min(elapsed,0.05)
      update(dt)
      if (this.wireframe) this.scanMeshes()
      this.renderFrame(dt)
      if(!ready){
        ready=true
        onReady()
      }
    }
    const updateVisibility=()=>{
      previous=undefined
      this.resolution?.reset()
      this.renderer.setAnimationLoop(contextLost || (this.mobile&&document.hidden) ? null : frame)
    }
    if(this.mobile)document.addEventListener('visibilitychange',updateVisibility)
    this.renderer.domElement.addEventListener('webglcontextlost',event=>{
      event.preventDefault()
      contextLost=true
      updateVisibility()
      reportRecovery(true)
    })
    this.renderer.domElement.addEventListener('webglcontextrestored',()=>{
      this.composer.reset()
      this.composer.setPixelRatio(this.renderRatio)
      this.renderer.shadowMap.needsUpdate=true
      this.buildEnvironment()
      contextLost=false
      reportRecovery(false)
      updateVisibility()
    })
    updateVisibility()
  }
}
