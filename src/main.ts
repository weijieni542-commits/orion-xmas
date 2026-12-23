import './style.css'
import { SceneManager } from './core/SceneManager'
import { CameraController } from './core/CameraController'
import { AudioFX } from './core/AudioFX'
import { buildCabin } from './scene/CabinBuilder'
import { buildFurniture } from './scene/FurnitureBuilder'
import { SpaceExterior } from './scene/SpaceExterior'
import { MinimalHUD } from './ui/MinimalHUD'
import { GaussianFX } from './effects/GaussianFX'
import { ZeroGravitySystem } from './effects/ZeroGravitySystem'
import { CabinEasterEggs } from './effects/CabinEasterEggs'
import { VoyageExtras } from './effects/VoyageExtras'
import { VoyageUI } from './ui/VoyageUI'
import { InteractionManager } from './core/InteractionManager'
import { MobileViewport } from './core/MobileViewport'

const app = document.querySelector<HTMLElement>('#app')!

function start() {
  const screen = new MobileViewport(app)
  const manager = new SceneManager(app,screen.mobile)
  const cabin = buildCabin()
  const viewport=cabin.object.getObjectByName('PanoramicViewport')!
  const furniture = buildFurniture()
  manager.scene.add(cabin.object, furniture.object)
  const space = new SpaceExterior(manager.scene)
  const audio = new AudioFX()
  if(screen.mobile)document.addEventListener('visibilitychange',()=>audio.setBackgrounded(document.hidden))
  let privacyClosed=false
  let privacyTime=0
  let afterOpening:(()=>void)|undefined
  const openViewport=(action:()=>void)=>{
    if(privacyTime===0&&!privacyClosed){action();return}
    privacyClosed=false
    afterOpening=action
  }
  const togglePrivacy=()=>{
    if(space.warping||controller.currentMode!=='cabin'||afterOpening)return
    privacyClosed=!privacyClosed
    voyage.announce(privacyClosed?'休眠防护启动':'休眠防护解除')
  }
  const warp=()=>openViewport(()=>extras.warp())
  const actions = {
    fly: () => controller.toggle(),
    gravity: () => {
      const active = gravity.toggle()
      hud.setToggle('gravity', active)
      audio.play(active ? 'gravity-on' : 'gravity-off')
    },
    scan: () => {
      hud.setToggle('scan', manager.toggleWireframe())
      audio.play('scan')
    },
    reset: () => {
      privacyClosed=false
      afterOpening=undefined
      gravity.reset()
      interactions.reset()
      eggs.reset()
      extras.reset()
      voyage.replayHunt()
      hud.setToggle('gravity', false)
    },
    sound: () => hud.setToggle('sound', audio.toggle()),
  }
  const hud = new MinimalHUD(app, actions, screen.mobile)
  const canvas = manager.renderer.domElement
  const effects = new GaussianFX(manager.camera)
  manager.scene.add(effects.object)
  const eggs = new CabinEasterEggs(manager, furniture.object, audio, effects, message => voyage.announce(message))
  const interactions = new InteractionManager(manager.camera, canvas, furniture.object, cabin.object, effects, (label, locked) => {
    canvas.classList.toggle('can-interact', Boolean(label) && !locked)
    hud.setAction(voyage.modalOpen ? '' : label, locked)
  }, () => gravity.controlling, sound => audio.play(sound), (kind,target) => {
    if(kind==='santa-badge'){
      if(eggs.activate(kind))voyage.scheduleClue(1)
    }
    else if(kind==='hologram'||kind==='gramophone')eggs.activate(kind)
    else if(kind==='privacy-switch')togglePrivacy()
    else if(kind==='warp-lever')warp()
    else if(kind!=='viewport-window'||(!privacyClosed&&privacyTime===0))extras.activate(kind,target)
  }, () => voyage.scheduleClue(2), screen)
  const gravity = new ZeroGravitySystem(manager.scene, interactions.dynamicFloatables)
  const controller = new CameraController(manager.camera, canvas, mode => {hud.setMode(mode);voyage.setMode(mode)}, 
    furniture.canStandAt, event => interactions.activate(event), openViewport, screen)

  const photograph=()=>{audio.play('shutter');voyage.photograph(manager,space.region)}
  const voyage=new VoyageUI(app,controller,furniture.greeting,photograph,clue=>audio.play(clue===1?'wish':'celebrate'),screen)
  const extras=new VoyageExtras(manager.scene,furniture.object,manager,space,audio,voyage,()=>gravity.active,()=>interactions.collected)

  window.addEventListener('pointerdown', () => audio.prime(), { capture: true })
  const shortcuts: Record<string, () => void> = {
    KeyG: actions.gravity, KeyX: actions.scan, KeyR: actions.reset, KeyM: actions.sound,
    KeyH: () => voyage.setHidden(hud.toggleVisibility()),
    KeyV: warp, KeyB: togglePrivacy, KeyP: photograph,
    ...Object.fromEntries(Array.from({length:5},(_,i)=>['Digit'+(i+1),()=>voyage.go(i)])),
  }
  window.addEventListener('keydown', event => {
    if (voyage.modalOpen || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return
    audio.prime()
    shortcuts[event.code]?.()
  })

  let time = 0
  let region = space.region
  manager.start(dt => {
    time += dt
    const before=privacyTime
    privacyTime=Math.min(1.7,Math.max(0,privacyTime+(privacyClosed?dt:-dt)))
    if(before===0&&privacyTime>0||before>=.8&&privacyTime<.8)audio.play('privacy-shutter')
    if(before<=.8&&privacyTime>.8||before===1.7&&privacyTime<1.7)audio.play('privacy-curtain')
    const ease=(value:number)=>{const t=Math.min(1,Math.max(0,value));return t*t*(3-2*t)}
    cabin.updatePrivacy(ease(privacyTime/.8),ease((privacyTime-.8)/.9),privacyClosed)
    viewport.userData.interactable=privacyClosed||privacyTime>0?undefined:'viewport-window'
    if(privacyTime===0&&afterOpening){
      const action=afterOpening
      afterOpening=undefined
      action()
    }
    furniture.update(time)
    controller.update(dt)
    interactions.update(dt)
    gravity.update(dt)
    eggs.update(dt)
    space.update(dt,manager.camera,manager.scanning)
    if(region!==space.region){region=space.region;voyage.announce(region)}
    extras.update(dt)
    cabin.update(time,space.warpStrength,manager.scanning,space.sectorIndex)
    manager.updateAtmosphere(dt,time,extras.ambience===0&&(privacyClosed||privacyTime>0)?1:extras.ambience,space.warpStrength,space.warpBlur)
    effects.update(dt)
  })
}

if (document.createElement('canvas').getContext('webgl2')) {
  start()
} else {
  app.textContent = '此浏览器无法启动 WebGL 2。请检查硬件加速设置后重新加载。'
  app.classList.add('unsupported')
}
