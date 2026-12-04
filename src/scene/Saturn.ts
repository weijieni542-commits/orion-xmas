import * as T from 'three'

const vertex = `
varying vec3 local;
varying vec3 viewNormal;
varying vec3 eye;
void main(){
  local=position;
  vec4 v=modelViewMatrix*vec4(position,1.);
  eye=-v.xyz;
  viewNormal=normalize(normalMatrix*normal);
  gl_Position=projectionMatrix*v;
}`

const ringPattern = `
float ringOpacity(float r) {
  float edge=smoothstep(27.0,32.0,r)*(1.-smoothstep(50.2,52.0,r));
  float cassini=smoothstep(.54,1.04,abs(r-44.0));
  float cRing=.32+.68*smoothstep(30.7,37.3,r);
  float braids=.67+.11*sin(r*11.7)+.10*sin(r*29.6)+.078*sin(r*51.0);
  float encke=1.-.67*exp(-pow((r-49.21)*11.,2.));
  return edge*mix(.025,1.,cassini)*cRing*braids*encke;
}
`

const grain = `
float hash(vec3 p) {
  p=fract(p*.3183099+vec3(.1,.25,.39))*17.;
  return fract((p.x+p.y+p.z)*p.x*p.y*p.z);
}
float noise(vec3 p){
  vec3 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+1.),f.x),f.y),f.z);
}
float fbm(vec3 p){
  float v=0.,amp=.50;
  for(int i=0;i<4;i++){v+=amp*noise(p);p=p*2.13+vec3(5.1,3.2,7.1);amp*=.5;}
  return v;
}
`

export function buildSaturn(time: {value:number}) {
  const saturn = new T.Group()
  saturn.name='SaturnRegion'
  saturn.position.set(10,2.6,-148)
  saturn.rotation.set(-.39,.071,-.412)
  const sun={value:new T.Vector3(-.65,.48,.59).normalize()}
  const planet = new T.Mesh(new T.SphereGeometry(24,96,64),new T.ShaderMaterial({
    vertexShader:vertex,uniforms:{time,sun},
    fragmentShader:ringPattern+grain+`
      uniform vec3 sun;
      uniform float time;
      varying vec3 local,viewNormal,eye;
      float castRing(vec3 surface,vec3 lamp){
        float t=-surface.y/lamp.y;
        vec3 crossing=surface+lamp*max(t,0.);
        return ringOpacity(length(crossing.xz))*smoothstep(0.,1.,t);
      }
      void main(){
        vec3 p=normalize(local);
        float rolled=fbm(vec3(p.xz*5.4,p.y*14.5)+vec3(time*.027,11.,3.));
        float latitude=p.y+.018*(rolled-.40)+.0038*sin(p.x*27.+p.z*49.);
        float fine=fbm(vec3(p.xz*15.,p.y*64.)+vec3(time*.075,2.,1.));
        float band=.46+.22*sin(latitude*47.+fine*2.)+.13*sin(latitude*89.-rolled)+.13*cos(latitude*24.2);
        float polar=smoothstep(.71,.98,abs(p.y));
        vec3 cream=vec3(.94,.75,.49), chestnut=vec3(.38,.211,.116),silver=vec3(.63,.59,.50);
        vec3 albedo=mix(chestnut,cream,smoothstep(.10,.89,band+fine*.17));
        albedo=mix(albedo,silver,.59*polar+.16*fine);
        float day=smoothstep(-.17,.65,dot(p,sun));
        float shadow=.40*castRing(local,sun)+.30*castRing(local,normalize(sun+vec3(0.,.013,.016)))
          +.30*castRing(local,normalize(sun+vec3(0.,-.014,-.017)));
        float rim=pow(1.-max(0.,dot(normalize(viewNormal),normalize(eye))),4.1);
        vec3 mist=vec3(.42,.26,.12)*rim*(.09+.69*day);
        vec3 night=vec3(.017,.012,.022)+albedo*.048;
        gl_FragColor=vec4(mix(night,albedo*1.08,day*(1.-.83*shadow))+mist,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  planet.name='SaturnAtmosphere'
  saturn.add(planet)

  const ringGeometry=new T.RingGeometry(27,52,192,10)
  ringGeometry.rotateX(-Math.PI/2)
  const rings=new T.Mesh(ringGeometry,new T.ShaderMaterial({
    vertexShader:vertex,uniforms:{time,sun},transparent:true,depthWrite:false,side:T.DoubleSide,
    fragmentShader:ringPattern+`
      uniform vec3 sun;
      uniform float time;
      varying vec3 local,viewNormal,eye;
      void main(){
        float r=length(local.xz);
        float alpha=ringOpacity(r);
        float closestAt=-dot(local,sun);
        float closest=length(local+max(closestAt,0.)*sun);
        float umbra=(1.-smoothstep(23.5,24.7,closest))*smoothstep(0.,2.2,closestAt);
        float lanes=.50+.31*sin(r*.93)+.18*sin(r*13.4);
        vec3 ice=mix(vec3(.39,.44,.56),vec3(.97,.84,.68),smoothstep(.07,.83,lanes));
        float sparkle=pow(.5+.5*sin(atan(local.z,local.x)*173.+r*44.+time*.72),17.)*.12;
        float sideLight=.72+.24*abs(dot(normalize(viewNormal),normalize(eye)));
        vec3 lit=ice*sideLight*(1.-.955*umbra)+(1.-umbra)*vec3(.84,.96,1.1)*sparkle;
        gl_FragColor=vec4(lit,alpha*(.74+.20*umbra));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }))
  rings.name='CassiniIceRings'
  saturn.add(rings)
  return saturn
}

