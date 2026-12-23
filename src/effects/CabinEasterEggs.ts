import * as T from 'three'
import type { AudioFX } from '../core/AudioFX'
import type { HiddenAction } from '../core/InteractionManager'
import type { SceneManager } from '../core/SceneManager'
import { AuroraProjection } from './AuroraProjection'
import type { GaussianFX } from './GaussianFX'
import { SantaSleigh } from './SantaSleigh'

export class CabinEasterEggs {
  private readonly aurora: AuroraProjection
  private readonly sleigh = new SantaSleigh()
  private readonly record: T.Object3D
  private readonly arm: T.Object3D
  private readonly horn: T.Object3D
  private readonly notes = new T.Group()
  private readonly noteSlots: { sprite:T.Sprite; life:number; position:T.Vector3 }[]
  private readonly spark = new T.Vector3()
  private nextSpark = 0
  private speed = 0
  private angle = 0

  constructor(
    private readonly manager: SceneManager,
    furniture: T.Group,
    private readonly audio: AudioFX,
    private readonly effects: GaussianFX,
    private readonly announce: (message:string)=>void,
  ) {
    this.aurora = new AuroraProjection(furniture.getObjectByName('HolographicStarChart')!,
      amount => manager.dimOverhead(amount))
    this.record = furniture.getObjectByName('GramophoneRecord')!
    this.arm = furniture.getObjectByName('GramophoneTonearm')!
    this.horn = furniture.getObjectByName('GramophoneHornMouth')!
    this.arm.rotation.set(.23,-.42,0)
    const ink=document.createElement('canvas');ink.width=ink.height=64
    const ctx=ink.getContext('2d')!
    ctx.textAlign='center';ctx.font='bold 52px Georgia, serif'
    ctx.fillStyle='#ffe2a8';ctx.shadowColor='#ffba59';ctx.shadowBlur=12
    ctx.fillText('♪',32,54)
    const texture=new T.CanvasTexture(ink);texture.colorSpace=T.SRGBColorSpace
    this.noteSlots=Array.from({length:5},()=>{
      const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
      sprite.visible=false
      this.notes.add(sprite)
      return {sprite,life:0,position:new T.Vector3()}
    })
    this.notes.name='GramophoneNotes'
    manager.scene.add(this.aurora.object, this.sleigh.object, this.notes)
  }

  activate(kind: HiddenAction) {
    switch (kind) {
      case 'hologram': this.aurora.toggle(); break
      case 'santa-badge': return this.sleigh.trigger()
      case 'gramophone': this.announce(this.audio.toggleGramophone()); break
    }
  }

  reset() {
    this.aurora.reset()
    this.sleigh.reset()
    this.audio.resetEasterEggs()
    this.arm.rotation.set(.23,-.42,0)
    this.record.rotation.y = this.angle = this.speed = this.nextSpark = 0
    for(const slot of this.noteSlots){slot.life=0;slot.sprite.visible=false}
  }

  update(dt: number) {
    this.aurora.update(dt, this.manager.scanning)
    this.sleigh.update(dt)
    this.audio.update(this.sleigh.active ? this.sleigh.progress : undefined)
    const playing=this.audio.musicPlaying
    this.speed=T.MathUtils.damp(this.speed,playing?1.82:0,playing?3.8:2.5,dt)
    this.angle=(this.angle+dt*this.speed)%(Math.PI*2)
    this.record.rotation.y=this.angle
    this.arm.rotation.y=T.MathUtils.damp(this.arm.rotation.y,playing?.36:-.42,4.3,dt)
    this.arm.rotation.x=T.MathUtils.damp(this.arm.rotation.x,playing&&this.arm.rotation.y>.12?.05:.23,4.6,dt)
    this.notes.visible=!this.manager.scanning
    if (playing&&!this.manager.scanning) {
      this.nextSpark -= dt
      if (this.nextSpark <= 0) {
        this.nextSpark = .93
        this.horn.getWorldPosition(this.spark)
        const slot=this.noteSlots.find(note=>note.life<=0)
        if(slot){slot.position.copy(this.spark);slot.life=1.88;slot.sprite.visible=true}
        this.effects.triggerMusicSparkles(this.spark)
      }
    }
    for(const slot of this.noteSlots)if(slot.life>0){
      slot.life=Math.max(0,slot.life-dt)
      const t=1-slot.life/1.88
      slot.sprite.visible=slot.life>0
      slot.sprite.position.copy(slot.position).addScaledVector(this.spark.set(.45,.46,-.07),t)
      slot.sprite.material.opacity=Math.sin(Math.PI*t)*.79
      slot.sprite.scale.setScalar(.07+.067*t)
    }
  }
}

