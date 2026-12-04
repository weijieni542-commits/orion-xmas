import * as T from 'three'

export function seededRandom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

// A stem with swept side shoots. Each needle is a folded, tapered blade.
export function firSprig() {
  const points: number[] = [], colors: number[] = []
  const random = seededRandom(72)
  const dark = new T.Color(0x25513a), tip = new T.Color(0x5f9a62)
  const c = new T.Color()
  const blade = (x: number, y: number, z: number, dx: number, dy: number, dz: number, width: number) => {
    const length = Math.hypot(dx, dz) || 1
    const u = dz / length * width, v = -dx / length * width
    const peak = [x + dx * .34, y + dy * .35 + width * .65, z + dz * .34]
    points.push(x-u,y,z-v,...peak,x+dx,y+dy,z+dz,...peak,x+u,y,z+v,x+dx,y+dy,z+dz)
    for (const k of [.17,.50,.92,.59,.25,1]) {
      c.copy(dark).lerp(tip,k)
      colors.push(c.r,c.g,c.b)
    }
  }
  // Overlapping dark lobes sit beneath the separate needles, leaving a jagged silhouette.
  for (const side of [-1,1]) for(let i=0;i<15;i++){
    const a=i/15,b=(i+1)/15
    const edge=(t:number,j:number)=>Math.sin(Math.PI*t)**.78*(.31-.145*t)*(j%2?.61:1)
    const w0=side*edge(a,i),w1=side*edge(b,i+1)
    const rise=(t:number)=>.04*Math.sin(t*3.2)
    points.push(0,rise(a),a,w0,rise(a)-.017,a+.014,w1,rise(b)-.021,b,
      0,rise(a),a,w1,rise(b)-.021,b,0,rise(b),b)
    for(const value of [.12,.35,.31,.08,.29,.16]){
      c.copy(dark).lerp(tip,value)
      colors.push(c.r,c.g,c.b)
    }
  }
  for (let i=0;i<16;i++) {
    const z = i/16 * .91
    for (const side of [-1,1]) {
      const reach = (.11+.16*Math.sin((z+.09)*Math.PI))*(1-.64*z)
      const twigZ = .08 + .09*(1-z)
      const twigY = (random()-.37)*.14
      for (let j=0;j<5;j++) {
        const t = j*.19
        const needle = (.078-.038*t)*(1-.48*z)*(.73+random()*.49)
        blade(side*reach*t,twigY*t,z+twigZ*t,side*needle*.85,
          needle*(random()-.26)*.75,needle*(.68+.30*random()),.0115*(1-.31*z))
      }
    }
    blade(0,0,z,(random()-.5)*.072,.018+random()*.04,.14*(1-z)+.028,.010*(1-.35*z))
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}

export function warmFairyLights(positions: T.Vector3[], seed = 18) {
  const random = seededRandom(seed)
  const geometry = new T.BufferGeometry().setFromPoints(positions)
  geometry.setAttribute('glimmer',new T.Float32BufferAttribute(positions.flatMap(()=>[random()*44,.58+random()*.67]),2))
  const material = new T.ShaderMaterial({
    uniforms: { time:{value:0}, pixelRatio:{value:Math.min(devicePixelRatio,1.5)} },
    transparent:true, depthWrite:false, blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 glimmer;
      uniform float time,pixelRatio;
      varying float shimmer;
      void main() {
        vec4 eye=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*eye;
        shimmer=.60+.34*sin(time*(1.7+.68*glimmer.y)+glimmer.x)+.06*sin(time*4.1+glimmer.x*2.);
        gl_PointSize=clamp(21.*glimmer.y/max(.62,-eye.z),1.9,11.)*pixelRatio;
      }`,
    fragmentShader:`
      varying float shimmer;
      void main(){
        vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);
        float core=exp(-r*10.);float halo=exp(-r*2.7)*(1.-smoothstep(.66,1.,r));
        gl_FragColor=vec4(vec3(2.50,1.18,.31),(.76*core+.18*halo)*shimmer);
      }`,
  })
  return new T.Points(geometry,material)
}
