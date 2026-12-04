import * as THREE from 'three'
import { CosmicWonders, regions } from './CosmicWonders'
import { warpDuration } from './WarpTunnel'

const sphereVertex = `
varying vec3 surface;
varying vec3 normalView;
varying vec3 eye;
void main() {
  surface = normalize(position);
  vec4 view = modelViewMatrix * vec4(position, 1.);
  normalView = normalize(normalMatrix * normal);
  eye = -view.xyz;
  gl_Position = projectionMatrix * view;
}`

const noise = `
float hash(vec3 p) {
  p = fract(p * .3183099 + vec3(.1, .2, .3));
  p *= 17.;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  vec3 x = vec3(1.,0.,0.), y = x.yxy, z = x.yyx;
  return mix(mix(mix(hash(i),hash(i+x),f.x),mix(hash(i+y),hash(i+x+y),f.x),f.y),
             mix(mix(hash(i+z),hash(i+x+z),f.x),mix(hash(i+y+z),hash(i+x+y+z),f.x),f.y),f.z);
}
float fbm(vec3 p) {
  float value = 0., weight = .52;
  for (int i=0; i<6; i++) {
    value += noise(p) * weight;
    p = p * 2.06 + vec3(7., 2., 5.);
    weight *= .5;
  }
  return value;
}
`

export class SpaceExterior {
  private readonly group = new THREE.Group()
  private readonly earth: THREE.Mesh
  private readonly earthAtmosphere: THREE.Mesh
  private readonly wonders = new CosmicWonders()
  private readonly orbit = new THREE.Group()
  private readonly nebula: THREE.Mesh
  private sector = 0
  private warpTime = warpDuration
  private warpStart = 0
  private switched = false
  private readonly moon = new THREE.Group()
  private readonly clock = { value: 0 }
  private readonly sun = new THREE.Vector3(-0.77, 0.56, 0.33).normalize()
  private readonly sunView = new THREE.Vector3()
  private readonly center = new THREE.Vector3(-17, -4, -166)

  constructor(scene: THREE.Scene) {
    scene.add(this.group)
    this.group.add(this.orbit,this.wonders.saturn,this.wonders.rose,this.wonders.travel)
    const nebula = new THREE.Mesh(new THREE.SphereGeometry(1050, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: sphereVertex,
      fragmentShader: noise + `
        varying vec3 surface;
        void main() {
          vec3 p = normalize(surface);
          float drift = fbm(p*5.7+vec3(8.,3.,7.));
          float wisps = smoothstep(.35,.76,fbm(p*12.+drift*1.8));
          float belt = exp(-abs(dot(p,normalize(vec3(.38,.78,.04)))+.09)*5.);
          vec3 dust = mix(vec3(.007,.012,.034),vec3(.027,.013,.044),drift);
          gl_FragColor = vec4(vec3(.0011,.002,.005)+dust*(belt*wisps*.75+drift*.14),1.);
        }`,
    }))
    this.nebula = nebula
    nebula.name = 'DeepSpaceNebula'
    nebula.renderOrder = -1
    this.group.add(nebula)
    let seed = 611
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    for (const [radius, count, size] of [[230, 1380, 2.7], [480, 2300, 2.1], [830, 3500, 1.65]]) {
      const positions = [], phases = []
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2
        const y = random() * 2 - 1
        const radial = Math.sqrt(1 - y * y)
        positions.push(radius * radial * Math.cos(angle), radius * y, radius * radial * Math.sin(angle))
        phases.push(random() * 60, random())
      }
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
      geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 2))
      this.group.add(new THREE.Points(geometry, new THREE.ShaderMaterial({
        uniforms: { time: this.clock, size: { value: size * Math.min(devicePixelRatio, 1.75) } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          uniform float time, size;
          attribute vec2 phase;
          varying vec2 star;
          void main() {
            star = vec2((.53 + .47*sin(time*(.6+phase.y)+phase.x)) * (.38+.62*phase.y),phase.y);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
            gl_PointSize = size * (.62+phase.y*.82);
          }`,
        fragmentShader: `
          varying vec2 star;
          void main() {
            float d = length(gl_PointCoord-.5)*2.;
            gl_FragColor = vec4(mix(vec3(.44,.64,1.),vec3(1.,.86,.67),star.y),
              star.x * (1.-smoothstep(.02,1.,d)));
          }`,
      })))
    }

    const light = { value: this.sunView }
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(28, 96, 64), new THREE.ShaderMaterial({
      uniforms: { time: this.clock, sun: light },
      vertexShader: sphereVertex,
      fragmentShader: noise + `
        uniform float time;
        uniform vec3 sun;
        varying vec3 surface, normalView, eye;
        void main() {
          vec3 p = normalize(surface);
          vec3 n = normalize(normalView);
          float incidence = dot(n,sun);
          float daylight = smoothstep(-.13,.57,incidence);
          float land = fbm(p*3.2+vec3(2.1,7.2,3.7));
          float detail = fbm(p*38.);
          vec3 ocean = mix(vec3(.009,.055,.19),vec3(.014,.24,.43),smoothstep(.37,.51,land));
          vec3 terrain = mix(vec3(.048,.19,.10),vec3(.48,.34,.15),smoothstep(.49,.76,detail+abs(p.y)*.14));
          terrain = mix(terrain,vec3(.2,.18,.13),smoothstep(.63,.89,land)*.7);
          vec3 base = mix(ocean,terrain,smoothstep(.492,.525,land));
          base = mix(base,vec3(.56,.76,.89),smoothstep(.82,.99,abs(p.y)+detail*.14));
          float cloud = fbm(p*8.5+vec3(time*.008,sin(p.x*9.)*.24,11.));
          cloud += .085*sin(p.y*31. + fbm(p*5.)*12.);
          base = mix(base,vec3(.76,.87,.97),smoothstep(.49,.71,cloud)*.92);
          float rim = pow(1.-max(0.,dot(n,normalize(eye))),4.0);
          vec3 night = vec3(.003,.01,.035) + base * vec3(.021,.029,.052);
          float city = smoothstep(.974,.998,hash(floor(p*295.))) *
            smoothstep(.50,.54,land) * (1.-smoothstep(.6,.74,land)) *
            (1.-smoothstep(-.23,.04,incidence)) * (1.-smoothstep(.64,.83,abs(p.y)));
          vec3 sunset = vec3(.068,.025,.009)*exp(-abs(incidence+.02)*11.);
          vec3 glow = vec3(.036,.28,.79)*rim*(.17+.86*daylight);
          gl_FragColor = vec4(mix(night,base*1.07,daylight)+sunset+glow+vec3(.22,.087,.019)*city,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.earth.position.copy(this.center)
    this.earth.rotation.z = -0.24
    this.orbit.add(this.earth)
    const atmosphere = new THREE.Mesh(new THREE.SphereGeometry(28.85, 80, 56), new THREE.ShaderMaterial({
      uniforms: { sun: light },
      vertexShader: sphereVertex,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      fragmentShader: `
        uniform vec3 sun;
        varying vec3 normalView, eye;
        void main() {
          vec3 n=normalize(normalView);
          float tangent = abs(dot(n,normalize(eye)));
          float rim = exp(-tangent*8.);
          float lit = .14+.86*smoothstep(-.35,.61,dot(n,sun));
          gl_FragColor = vec4(.16,.52,1.,rim*lit*.92);
        }`,
    }))
    this.earthAtmosphere=atmosphere
    atmosphere.position.copy(this.center)
    this.orbit.add(atmosphere)

    const lunarSurface = new THREE.Mesh(new THREE.SphereGeometry(5.0, 48, 32), new THREE.ShaderMaterial({
      uniforms: { sun: light },
      vertexShader: sphereVertex,
      fragmentShader: noise + `
        uniform vec3 sun;
        varying vec3 surface, normalView;
        void main() {
          vec3 p = normalize(surface);
          float rock = .13 + .47*fbm(p*7.) + .19*fbm(p*45.);
          float crater = 0.;
          for (int i=0; i<13; i++) {
            float k = float(i)+1.;
            vec3 mark = normalize(vec3(sin(k*32.4),cos(k*53.2),sin(k*18.7+1.)));
            float r = .09 + .21*fract(sin(k*71.2)*132.42);
            float d=distance(mark,p)/r;
            float edge = (d-.92)*11.;
            crater += -.19*(1.-smoothstep(.55,.89,d)) + .09*exp(-edge*edge);
          }
          float lit = .028+.972*smoothstep(-.10,.76,dot(normalize(normalView),sun));
          gl_FragColor=vec4(vec3(.87,.91,1.)*max(.08,rock+crater)*lit,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }))
    this.moon.add(lunarSurface)
    this.orbit.add(this.moon)
    this.update(0, new THREE.Camera())
  }

  get sectorIndex() { return this.sector }
  get region() { return regions[this.sector] }
  get warping() { return this.warpTime < warpDuration }
  get warpStrength() {
    return THREE.MathUtils.smoothstep(this.warpTime,0,1.64)*
      (1-THREE.MathUtils.smoothstep(this.warpTime,2.02,warpDuration))
  }

  get warpBlur() {
    const t=this.warpTime, smooth=THREE.MathUtils.smoothstep
    return .88*smooth(t,.09,1.02)*(1-smooth(t,1.10,1.56))+
      .56*smooth(t,2.03,2.38)*(1-smooth(t,2.46,3.41))
  }

  warp() {
    if(this.warping) return false
    this.warpTime=0
    this.warpStart=performance.now()
    this.switched=false
    return true
  }

  wish() {return this.wonders.shower()}

  reset() {
    this.sector=0
    this.warpTime=warpDuration
    this.switched=false
    this.wonders.reset()
  }

  update(dt: number, camera: THREE.Camera, scan=false) {
    if(this.warping) {
      this.warpTime=Math.min(warpDuration,(performance.now()-this.warpStart)/1000)
      if(!this.switched&&this.warpTime>=1.8){
        this.sector=(this.sector+1)%regions.length
        this.switched=true
      }
    }
    this.orbit.visible=this.sector===0
    this.nebula.visible=!scan&&this.sector!==2
    this.wonders.saturn.visible=this.sector===1
    this.wonders.rose.visible=!scan&&this.sector===2
    const smooth=THREE.MathUtils.smoothstep,t=this.warpTime
    const retreat=1-smooth(t,.06,1.67)
    const emergence=smooth(t,1.82,warpDuration)
    const size=this.switched?.68+.32*emergence:.54+.46*retreat
    const veil=this.switched?.18+.82*emergence:.27+.73*retreat
    const scale=this.warping?size:1
    this.earth.scale.setScalar(scale)
    this.earthAtmosphere.scale.setScalar(scale)
    this.moon.scale.setScalar(scale)
    this.wonders.saturn.scale.setScalar(scale)
    this.wonders.update(dt,this.warpStrength,scan,t,this.warping?veil:1)
    this.clock.value += dt
    this.earth.rotation.y += dt * 0.013
    const angle = this.clock.value * 0.036
    this.moon.position.set(51+13*Math.cos(angle*.57),24+5*Math.sin(angle*.54),-328+21*Math.sin(angle*.6))
    this.moon.rotation.y = angle
    camera.updateMatrixWorld()
    this.sunView.copy(this.sun).transformDirection(camera.matrixWorldInverse)
  }
}
