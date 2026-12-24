import * as THREE from 'three'
import { buildPrivacyWindow, buildWarpConsole } from './ViewportSystems'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const corners = [
  [-2.25, 0], [2.25, 0], [3, 0.65], [3, 2.73],
  [2.26, 3.4], [-2.26, 3.4], [-3, 2.73], [-3, 0.65],
].map(([x, y]) => new THREE.Vector2(x, y))

function roundedProfile() {
  return corners.flatMap((point, i) => {
    const start = point.clone().lerp(corners[(i + 7) % 8], 0.13)
    const end = point.clone().lerp(corners[(i + 1) % 8], 0.13)
    return new THREE.QuadraticBezierCurve(start, point, end).getPoints(5)
  })
}

const profile = roundedProfile()
type Rim = THREE.Vector3[]

function rim(z: number, sx = 1, sy = sx): Rim {
  return profile.map(({ x, y }) => new THREE.Vector3(x * sx, 1.7 + (y - 1.7) * sy, z))
}

function band(a: Rim, b: Rim, material: THREE.Material, parent: THREE.Group, arch = false) {
  const xyz: number[] = []
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length
    if (arch && Math.max(profile[i].y, profile[j].y) < 0.32) continue
    if (arch && (Math.abs(a[i].z - 0.1) < 0.1 || Math.abs(a[i].z - 2.1) < 0.1) && Math.max(profile[i].x, profile[j].x) < -1.8 &&
        Math.max(profile[i].y, profile[j].y) < 0.98) continue
    for (const v of [a[i], a[j], b[j], a[i], b[j], b[i]]) xyz.push(v.x, v.y, v.z)
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(xyz, 3))
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function solid(color: number, metalness = 0.38, roughness = 0.46) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, side: THREE.DoubleSide })
}

function box(parent: THREE.Group, material: THREE.Material, size: number[], position: number[]) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material)
  mesh.position.set(position[0], position[1], position[2])
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function wood(anisotropy:number) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 512
  const ctx = canvas.getContext('2d')!
  let state = 37
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  ctx.fillStyle = '#4e2d23'
  ctx.fillRect(0, 0, 128, 512)
  for (let i = 0; i < 340; i++) {
    const x = random() * 128
    const y = random() * 512
    const length = random() * 480
    ctx.strokeStyle = i % 4 ? 'rgba(40,17,12,.18)' : 'rgba(222,148,82,.27)'
    ctx.lineWidth = 0.4 + random() * 1.5
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.bezierCurveTo(x + 3, y + length * 0.3, x - 3, y + length * 0.65, x + 1, y + length)
    ctx.stroke()
  }
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = anisotropy
  return map
}

export function buildCabin(mobile=false,anisotropy=8) {
  const cabin = new THREE.Group()
  const graphite = solid(0x252b33)
  const panels = solid(0x615044, 0.27)
  const silver = solid(0x796b61, 0.51)
  const bronze = solid(0x976344, 0.48)
  const shell = solid(0x5d687a, 0.57)
  const armor = solid(0x293749, 0.45)
  const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb66d).multiplyScalar(.89), side: THREE.DoubleSide })
  const cyan = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7acfff).multiplyScalar(2.3) })
  const timber = new THREE.MeshPhysicalMaterial({
    map:wood(anisotropy),roughness:.36,metalness:.06,clearcoat:.55,clearcoatRoughness:.26,
  })
  const lacquer = new Reflector(new THREE.PlaneGeometry(3.16,7.85),{
    color:0xe6aa82,textureWidth:448,textureHeight:288,multisample:0,clipBias:.003,
    shader:{
      uniforms:{color:{value:new THREE.Color()},tDiffuse:{value:null},textureMatrix:{value:new THREE.Matrix4()}},
      vertexShader:`
        uniform mat4 textureMatrix;
        varying vec4 mirrored;varying vec2 floorUV;
        void main(){
          mirrored=textureMatrix*vec4(position,1.);floorUV=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        uniform sampler2D tDiffuse; uniform vec3 color;
        varying vec4 mirrored;varying vec2 floorUV;
        void main(){
          vec2 q=mirrored.xy/max(mirrored.w,.001);
          vec2 r=vec2(.008,.012);
          vec3 lit=texture2D(tDiffuse,q).rgb*.29;
          lit+=texture2D(tDiffuse,q+r).rgb*.18+texture2D(tDiffuse,q-r).rgb*.18;
          lit+=texture2D(tDiffuse,q+vec2(r.x,-r.y)).rgb*.175;
          lit+=texture2D(tDiffuse,q+vec2(-r.x,r.y)).rgb*.175;
          float edge=smoothstep(0.,.045,floorUV.x)*smoothstep(0.,.045,1.-floorUV.x)
            *smoothstep(0.,.04,floorUV.y)*smoothstep(0.,.05,1.-floorUV.y);
          float grain=.9+.1*sin(floorUV.x*427.+floorUV.y*9.);
          gl_FragColor=vec4(min(lit,vec3(4.))*mix(vec3(1.),color,.25),edge*grain*.24);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  })
  lacquer.name='WalnutFloorReflection'
  // The floor's clearcoat still reflects the environment on mobile.
  lacquer.visible=!mobile
  lacquer.rotation.x=-Math.PI/2
  lacquer.position.y=.003
  const reflected = lacquer.material as THREE.ShaderMaterial
  reflected.transparent=true
  reflected.depthWrite=false
  reflected.blending=THREE.AdditiveBlending
  lacquer.raycast=()=>{}
  const mirrorRender=lacquer.onBeforeRender
  let lastMirror=-Infinity
  lacquer.onBeforeRender=(...args)=>{
    const now=performance.now()
    if(now-lastMirror<31)return
    lastMirror=now
    mirrorRender.apply(lacquer,args)
  }
  cabin.add(lacquer)

  cabin.name = 'CabinAndHull'
  const floorRim = (z: number) => rim(z).map((v) => v.setY(v.y < 0.13 ? v.y - 0.036 : v.y))
  band(floorRim(-4), floorRim(4), graphite, cabin)
  band(rim(4), rim(4, 0), panels, cabin)
  rearHatch(cabin, graphite, panels, bronze)
  band(rim(-4, 1.09, 1.18), rim(4.15, 1.09, 1.18), shell, cabin)
  band(rim(-4, 1.09, 1.18), rim(-4), armor, cabin)
  band(rim(4.15, 1.09, 1.18), rim(4.8, 0.80, 0.84), armor, cabin)
  band(rim(4.8, 0.80, 0.84), rim(4.8, 0), shell, cabin)

  for (const z of [-3.88, -1.9, 0.1, 2.1, 3.87]) {
    band(rim(z - 0.09), rim(z - 0.055, 0.955, 0.94), silver, cabin, true)
    band(rim(z - 0.055, 0.955, 0.94), rim(z + 0.055, 0.955, 0.94), graphite, cabin, true)
    band(rim(z + 0.055, 0.955, 0.94), rim(z + 0.09), silver, cabin, true)
  }

  for (let i = 0; i < 10; i++) {
    const x = (i - 4.5) * 0.32
    const seam = i % 2 ? 0.8 : -0.65
    box(cabin, timber, [0.31, 0.028, seam + 3.94], [x, -0.014, (seam - 3.96) / 2])
    box(cabin, timber, [0.31, 0.028, 3.94 - seam], [x, -0.014, (seam + 3.96) / 2])
  }
  for (const side of [-1, 1]) {
    box(cabin, panels, [0.62, 0.033, 7.94], [side * 1.93, -0.0165, 0])
    box(cabin, bronze, [0.035, 0.036, 7.94], [side * 1.62, -0.017, 0])
    box(cabin, graphite, [0.38, 0.095, 7.65], [side * 1.67, 3.27, 0])
    box(cabin, amber, [0.075, 0.026, 7.45], [side * 1.67, 3.21, 0])
    for (const z of [-2.89, -0.9, 1.10, 2.98]) {
      const wall = box(cabin, panels, [0.105, 1.72, 1.71], [side * 2.92, 1.69, z])
      wall.castShadow = true
      box(cabin, graphite, [0.12, 0.26, 1.58], [side * 2.85, 0.95, z])
      box(cabin, bronze, [0.071, 0.045, 1.5], [side * 2.79, 1.12, z])
      box(cabin, amber, [0.018, 0.022, 1.42], [side * 2.75, 1.12, z])
      box(cabin, silver, [0.9, 0.046, 1.73], [side * 0.65, 3.33, z])
      for (let i = 0; i < 5; i++) {
        box(cabin, graphite, [0.042, 0.16, 0.15], [side * 2.78, 0.94, z - 0.51 + i * 0.23])
      }
    }
  }

  const opening = rim(-4, 0.925, 0.865)
  band(rim(-4), rim(-3.95, 0.955, 0.91), silver, cabin)
  band(rim(-3.95, 0.955, 0.91), opening, graphite, cabin)
  band(opening, rim(-4.035, 0.914, 0.85), bronze, cabin)

  for (const z of [-2.7, -0.95, 0.87, 2.7]) {
    band(rim(z - 0.013, 1.092, 1.182), rim(z + 0.013, 1.092, 1.182), armor, cabin)
  }
  const spine = box(cabin, armor, [0.82, 0.23, 3.94], [0, 3.79, 0.78])
  spine.name = 'HullDorsalSpine'
  box(cabin, shell, [0.47, 0.13, 3.3], [0, 3.93, 0.95])
  const mast = box(cabin, armor, [0.12, 0.52, 0.16], [0, 4.22, -0.32])
  mast.rotation.x = -0.25
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.31, 24, 12, 0, Math.PI * 2, 0, 1.13), shell)
  dish.scale.y = 0.46
  dish.position.set(0, 4.5, -0.38)
  dish.rotation.x = -2.29
  dish.name = 'CommunicationsDish'
  cabin.add(dish)
  box(cabin, cyan, [0.046, 0.23, 0.045], [0, 4.62, -0.46])

  const exhaust = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, boost: {value:0} },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 plume;
      varying vec3 viewNormal, eye;
      void main() {
        plume = uv;
        vec4 p = modelViewMatrix * vec4(position, 1.);
        eye = -p.xyz;
        viewNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float time, boost;
      varying vec2 plume;
      varying vec3 viewNormal, eye;
      void main() {
        float t = 1.-plume.y;
        float edge = abs(dot(normalize(viewNormal), normalize(eye)));
        float wave = .84 + .16*sin(t*33.-time*8.+plume.x*15.);
        vec3 blue = mix(vec3(.45,1.3,2.6),vec3(.02,.2,.95),t);
        gl_FragColor = vec4(blue,pow(1.-t,2.)*wave*(.12+.25*edge)*(1.+5.*boost));
      }`,
  })
  const navigation: THREE.MeshBasicMaterial[] = []
  const glass = new THREE.MeshBasicMaterial({
    color: 0x79a8df, transparent: true, opacity: 0.065, depthWrite: false, side: THREE.DoubleSide,
  })
  const glassRim = (scale: number) => rim(-4 - 0.48 * (1 - scale * scale), scale * 0.925, scale * 0.865)
  const viewport = new THREE.Group()
  viewport.name = 'PanoramicViewport'
  viewport.userData.interactable = 'viewport-window'
  cabin.add(viewport)
  for (let i = 0; i < 8; i++) band(glassRim(i / 8), glassRim((i + 1) / 8), glass, viewport)
  const updateConsole=buildWarpConsole(cabin)
  const updatePrivacy=buildPrivacyWindow(cabin)

  for (const side of [-1, 1]) {
    for (const z of [-2.45, -0.15, 2.16]) {
      for (const y of [1.12, 2.52]) {
        box(cabin, armor, [0.022, 0.015, 2.19], [side * 3.274, y, z])
      }
    }
    const shape = new THREE.Shape()
    shape.moveTo(2.7, -2.5)
    shape.lineTo(3.48, -1.45)
    shape.lineTo(6.05, 1.85)
    shape.lineTo(5.85, 2.82)
    shape.lineTo(4.43, 3.45)
    shape.lineTo(2.7, 3.6)
    shape.closePath()
    const wing = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, {
      depth: 0.18, bevelSize: 0.12, bevelThickness: 0.085, bevelSegments: 2, steps: 1,
    }), shell)
    wing.rotation.x = Math.PI / 2
    wing.scale.x = side
    wing.position.y = 0.64
    cabin.add(wing)
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.61, 3.75, 12), armor)
    pod.rotation.x = Math.PI / 2
    pod.position.set(side * 3.52, 1.03, 2.88)
    cabin.add(pod)
    for (const [x, y, z, radius] of [[side * 3.52, 1.03, 4.81, 0.43], [side * 1.25, 1.65, 4.86, 0.63]]) {
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(radius * 1.16, radius, 0.34, 24), graphite)
      nozzle.rotation.x = Math.PI / 2
      nozzle.position.set(x, y, z)
      cabin.add(nozzle)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.84, 0.044, 10, 40), cyan)
      ring.position.set(x, y, z + 0.178)
      cabin.add(ring)
      const length = radius * 3.1
      const plume = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.78, 0.016, length, 24, 12, true), exhaust)
      plume.rotation.x = -Math.PI / 2
      plume.position.set(x, y, z + 0.18 + length / 2)
      plume.name = 'IonExhaust'
      cabin.add(plume)
      const glow = new THREE.PointLight(0x48aaff, 3, 3)
      glow.position.set(x, y, z + 0.4)
      glow.name='WarpThrusterGlow'
      cabin.add(glow)
    }
    const beacon = new THREE.MeshBasicMaterial({ color: side < 0 ? 0xff253c : 0x48f69a })
    navigation.push(beacon)
    const marker = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), beacon)
    marker.position.set(side * 6.03, 0.65, 1.87)
    marker.name = side < 0 ? 'PortNavigationLight' : 'StarboardNavigationLight'
    cabin.add(marker)
  }
  return {
    object: cabin,
    updatePrivacy,
    update(time: number, warp=0, scanning=false, sector=0) {
      lacquer.visible=!mobile&&!scanning
      updateConsole(time,warp,sector)
      exhaust.uniforms.boost.value=warp
      cyan.color.setHex(0x7acfff).multiplyScalar(1+warp*3.1)
      for(const glow of cabin.children) if(glow.name==='WarpThrusterGlow'&&glow instanceof THREE.PointLight)glow.intensity=3+warp*23
      exhaust.uniforms.time.value = time
      navigation[0].color.setHex(0xff253c).multiplyScalar(0.82 + 0.46 * (0.5 + 0.5 * Math.sin(time * 3.1)))
      navigation[1].color.setHex(0x48f69a).multiplyScalar(0.82 + 0.46 * (0.5 + 0.5 * Math.sin(time * 3.1 + 1.4)))
    },
  }
}

function rearHatch(parent: THREE.Group, graphite: THREE.Material, panel: THREE.Material, bronze: THREE.Material) {
  const hatch = new THREE.Group()
  hatch.name = 'RearAirlockHatch'
  hatch.userData.interactable = 'airlock-door'
  hatch.position.set(0, 1.42, 3.89)
  parent.add(hatch)
  const layer = (w: number, h: number, depth: number, bevel: number, z: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, depth, 4, bevel), material)
    mesh.position.z = z
    hatch.add(mesh)
  }
  layer(2.09, 2.78, 0.20, 0.095, 0, graphite)
  layer(1.9, 2.61, 0.18, 0.085, -0.047, bronze)
  layer(1.79, 2.50, 0.17, 0.081, -0.082, graphite)
  layer(1.68, 2.4, 0.14, 0.067, -0.114, panel)
  const marker = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb775).multiplyScalar(1.5) })
  for (const x of [-0.69, 0.69]) {
    box(hatch, graphite, [0.067, 0.47, 0.04], [x, -0.35, -0.2])
    box(hatch, marker, [0.014, 0.28, 0.017], [x, -0.35, -0.23])
  }
  box(hatch, graphite, [1.25, 0.017, 0.021], [0, -0.87, -0.194])
  box(hatch, graphite, [1.25, 0.017, 0.021], [0, 0.95, -0.194])

  const wreath = new THREE.Group()
  wreath.name = 'RearHatchChristmasWreath'
  wreath.position.set(0, 0.19, -0.25)
  hatch.add(wreath)
  const greens = [solid(0x174337, 0.05, 0.83), solid(0x2b684e, 0.04, 0.78)]
  wreath.add(new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.061, 12, 48), greens[0]))
  const geometry = new THREE.ConeGeometry(1, 1, 5)
  const foliage = new THREE.InstancedMesh(geometry, greens[1], 104)
  const pose = new THREE.Object3D()
  for (let i = 0; i < foliage.count; i++) {
    const a = i * Math.PI * 2 / foliage.count
    const r = 0.31 + Math.sin(i * 4.3) * 0.041
    pose.position.set(Math.cos(a) * r, Math.sin(a) * r, -0.036 + Math.sin(i * 2) * 0.024)
    pose.rotation.set(Math.sin(i) * 0.55, 0, a - (i % 2 ? 1.08 : 2.17))
    pose.scale.set(0.026, 0.14 + 0.033 * Math.sin(i * 6), 0.019)
    pose.updateMatrix()
    foliage.setMatrixAt(i, pose.matrix)
  }
  wreath.add(foliage)
  const bulb = new THREE.SphereGeometry(0.018, 10, 8)
  const crimson = solid(0xaa253e, 0.18, 0.39)
  for (let i = 0; i < 11; i++) {
    const a = i * 2 * Math.PI / 11 + 0.24
    const light = new THREE.Mesh(bulb, i % 3 ? marker : crimson)
    light.position.set(Math.cos(a) * 0.327, Math.sin(a) * 0.327, -0.073)
    wreath.add(light)
  }
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.018, 8, 20), crimson)
    loop.position.set(side * 0.072, -0.289, -0.09)
    loop.scale.set(1.16, 0.68, 0.56)
    loop.rotation.z = side * 0.39
    wreath.add(loop)
    box(wreath, crimson, [0.046, 0.112, 0.02], [side * 0.037, -0.36, -0.09]).rotation.z = side * 0.35
  }
  box(wreath, crimson, [0.066, 0.046, 0.032], [0, -0.293, -0.105])
}
