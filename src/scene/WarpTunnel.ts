import * as T from 'three'

export const warpDuration = 3.6

const vertex = `
varying vec2 surfaceUV;
void main(){surfaceUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`

export class WarpTunnel {
  readonly object = new T.Group()
  private readonly time = {value:0}
  private readonly depth = {value:0}
  private readonly flash = {value:0}
  private readonly shell: T.Mesh
  private readonly veil: T.Mesh

  constructor() {
    this.object.name='PhotonWarpTunnel'
    const geometry=new T.CylinderGeometry(5.7,33,86,116,18,true)
    geometry.rotateX(Math.PI/2)
    this.shell=new T.Mesh(geometry,new T.ShaderMaterial({
      uniforms:{time:this.time,depth:this.depth},vertexShader:vertex,
      side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      fragmentShader:`
        uniform float time,depth;
        varying vec2 surfaceUV;
        float lines(float x,float tight){return pow(.5+.5*sin(x),tight);}
        void main(){
          float a=surfaceUV.x*6.2831853, z=surfaceUV.y;
          float curl=.1*sin(z*11.-time*2.1)+.18*cos(z*6.+time*1.8);
          float silk=lines(a*26.+curl*8.+z*3.,9.)*.44;
          silk+=lines(a*66.-curl*13.+z*7.+time,18.)*.34;
          silk+=lines(a*117.+curl*16.-z*5.,33.)*.31;
          float bands=lines(z*92.-time*24.+sin(a*4.+z*17.)*.92,12.);
          float pulse=lines(z*45.-time*15.9+cos(a*5.-z*7.)*.66,5.);
          float fade=smoothstep(.01,.29,z)*(1.-smoothstep(.93,1.,z));
          vec3 tint=mix(vec3(.14,.49,1.56),vec3(.49,.20,1.21),.5+.5*cos(a*3.+z*8.+time));
          tint=mix(tint,vec3(.58,.88,1.8),pulse*.71);
          gl_FragColor=vec4(tint*(.82+1.35*bands),depth*fade*(.13+silk*.68+bands*.32+pulse*.19));
        }`,
    }))
    this.shell.name='WarpFlowCylinder'
    this.shell.position.set(0,1.62,-48.1)
    this.shell.renderOrder=3
    this.object.add(this.shell)

    this.veil=new T.Mesh(new T.PlaneGeometry(100,66),new T.ShaderMaterial({
      uniforms:{flash:this.flash,time:this.time},vertexShader:vertex,
      side:T.DoubleSide,transparent:true,depthWrite:false,
      fragmentShader:`
        uniform float time,flash;
        varying vec2 surfaceUV;
        void main(){
          vec2 p=(surfaceUV-.5)*vec2(1.38,1.);
          float r=length(p);
          float f=.64+.36*exp(-r*r*4.);
          float petals=.93+.07*sin(atan(p.y,p.x)*16.+r*24.-time*9.);
          vec3 c=mix(vec3(.49,.76,1.55),vec3(1.65,2.05,3.0),f*flash);
          gl_FragColor=vec4(c,flash*petals*(1.-smoothstep(.43,.69,r)));
        }`,
    }))
    this.veil.name='WarpHorizonFlash'
    this.veil.position.set(0,1.62,-38)
    this.veil.renderOrder=2
    this.object.add(this.veil)
    this.object.visible=false
  }

  update(t:number, scan:boolean) {
    const ease=T.MathUtils.smoothstep
    this.time.value=t
    this.depth.value=ease(t,1.03,1.40)*(1-ease(t,2.16,2.67))
    this.flash.value=ease(t,1.45,1.77)*(1-ease(t,1.87,2.28))
    this.shell.visible=this.depth.value>.006
    this.veil.visible=this.flash.value>.006
    this.object.visible=!scan&&(this.shell.visible||this.veil.visible)
  }
}

