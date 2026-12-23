export type Sound = 'gift' | 'heart' | 'tree' | 'blanket' | 'drawer' | 'toy' | 'gravity-on' | 'gravity-off' | 'scan' | 'celebrate' | 'warp' | 'wish' | 'cocoa' | 'droplet' | 'lamp' | 'shutter' | 'privacy-shutter' | 'privacy-curtain'

const silentNight = [
  [67,3],[69,1],[67,2],[64,6],[67,3],[69,1],[67,2],[64,6],
  [74,4],[74,2],[71,6],[72,4],[72,2],[67,6],
  [69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],
  [69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],
  [74,4],[74,2],[77,3],[74,1],[71,2],[72,6],[76,6],
  [72,3],[67,1],[64,2],[67,3],[65,1],[62,2],[60,9],
] as const

const jingles = [
  [64,2],[64,2],[64,4],[64,2],[64,2],[64,4],[64,2],[67,2],[60,3],[62,1],[64,8],
  [65,2],[65,2],[65,3],[65,1],[65,2],[64,2],[64,2],[64,1],[64,1],[62,2],[62,2],[64,2],[62,4],[67,4],
] as const
const merryChristmas = [
  [67,2],[72,2],[72,1],[74,1],[72,1],[71,1],[69,4],[69,2],[74,2],[74,1],[76,1],[74,1],[72,1],[71,4],
  [67,2],[76,2],[76,1],[77,1],[76,1],[74,1],[72,4],[69,2],[67,1],[67,1],[69,2],[74,2],[71,2],[72,6],
] as const
const chords = {
  C:[48,55,60,64], F:[41,53,57,60], G:[43,55,59,62],
  G7:[43,55,59,65], Am:[45,52,57,60], Dm:[50,53,57,62],
  D7:[50,54,57,60], E7:[40,52,56,62],
} as const
type Chord = keyof typeof chords
type VinylNote = { beat:number; note:number; length:number; voice:'lead'|'pluck'|'bass' }
function arrange(melody:readonly (readonly [number,number])[], measure:number, harmony:Chord[], pickup=0) {
  const notes:VinylNote[]=[]
  let beat=0
  for(const [note,length] of melody){
    notes.push({beat,note,length,voice:'lead'})
    beat+=length
  }
  for(let at=pickup,bar=0;at<beat;at+=measure,bar++){
    const chord=chords[harmony[bar%harmony.length]]
    notes.push({beat:at,note:chord[0]-12,length:Math.min(measure,beat-at),voice:'bass'})
    const pluck=[chord[1],chord[2],chord[3],chord[2]]
    for(let i=0;i<measure/2&&at+i*2<beat;i++){
      notes.push({beat:at+i*2,note:pluck[i%pluck.length],length:2,voice:'pluck'})
    }
  }
  return {notes:notes.sort((a,b)=>a.beat-b.beat),length:beat+2.6}
}

const songs = [
  arrange(silentNight,6,['C','C','C','C','G7','G','C','C','F','F','C','C','F','F','C','C','G7','G7','C','C','C','G7','C']),
  arrange(jingles,8,['C','C','C','C','F','C','G7','G7','C','F','C','G7','C']),
  arrange(merryChristmas,6,['C','F','D7','G','E7','Am','F','G7','C','Dm','G7','C'],2),
]
const hz=(note:number)=>440*2**((note-69)/12)
export const musicTitles = ['《平安夜》 Silent Night','《铃儿响叮当》 Jingle Bells','《祝你圣诞快乐》 We Wish You a Merry Christmas','留声机已暂停']

export class AudioFX {
  private context?: AudioContext
  private backgrounded = false
  private output?: GainNode
  private noise?: AudioBuffer
  private unlock?: Promise<void>
  private enabled = true
  private track = 3
  private warpBus?: GainNode
  private vinyl?: {bus:GainNode; filter:BiquadFilterNode; delay:DelayNode; feedback:GainNode; noise:AudioBufferSourceNode}
  private nextCrackle=0
  private noteIndex = 0
  private nextNote = 0
  private sleigh?: { noise: AudioBufferSourceNode; pan: StereoPannerNode; wind: GainNode; beat: number }

  get musicPlaying() { return this.track < songs.length }

  toggleGramophone() {
    this.pauseMusic()
    this.track=(this.track+1)%musicTitles.length
    this.noteIndex=0
    return musicTitles[this.track]
  }

  resetEasterEggs() {
    this.track=3
    this.releaseWarp()
    this.pauseMusic()
    this.noteIndex = 0
    this.stopSleigh()
  }

  update(sleighProgress?: number) {
    if (this.context?.state !== 'running') return
    if (this.musicPlaying) this.updateMusic()
    if (sleighProgress === undefined) this.stopSleigh()
    else this.updateSleigh(sleighProgress)
  }

  private updateMusic() {
    const ctx=this.context!
    if(!this.vinyl){
      const bus=ctx.createGain()
      const filter=ctx.createBiquadFilter()
      filter.type='lowpass';filter.frequency.value=3050
      const delay=ctx.createDelay(.4)
      delay.delayTime.value=.113
      const echo=ctx.createBiquadFilter()
      echo.type='lowpass';echo.frequency.value=1460
      const feedback=ctx.createGain()
      feedback.gain.value=.18
      filter.connect(bus)
      filter.connect(delay).connect(echo).connect(feedback)
      feedback.connect(delay);feedback.connect(bus)
      bus.connect(this.output!)
      const noise=ctx.createBufferSource()
      noise.buffer=this.noise!;noise.loop=true
      const dust=ctx.createBiquadFilter()
      dust.type='lowpass';dust.frequency.value=730
      const level=ctx.createGain()
      level.gain.value=.003
      noise.connect(dust).connect(level).connect(bus)
      noise.start()
      this.vinyl={bus,filter,delay,feedback,noise}
      this.nextNote=ctx.currentTime+.04
      this.nextCrackle=ctx.currentTime+.65
    }
    const {filter,bus}=this.vinyl
    const song=songs[this.track]
    const tempo=[.242,.184,.191][this.track]
    if(this.nextNote<ctx.currentTime-.2)this.nextNote=ctx.currentTime+.03
    while(this.nextNote<=ctx.currentTime+.075){
      const entry=song.notes[this.noteIndex]
      const t=Math.max(this.nextNote,ctx.currentTime+.004)
      const f=hz(entry.note)
      if(entry.voice==='lead'){
        const length=.34+Math.min(entry.length,6)*.041
        this.vinylLead(t,f,length,filter)
      }else if(entry.voice==='pluck'){
        this.tone(t,f*1.002,f,.48,.031,'triangle',filter)
      }else{
        this.tone(t,f,f,Math.max(.64,entry.length*tempo),.051,'sine',filter)
      }
      this.noteIndex=(this.noteIndex+1)%song.notes.length
      const next=this.noteIndex===0?song.length:song.notes[this.noteIndex].beat
      this.nextNote+=(next-entry.beat)*tempo
    }
    if(ctx.currentTime>=this.nextCrackle){
      this.noisePop(ctx.currentTime+.01,.034,1250,.005,bus)
      this.nextCrackle=ctx.currentTime+.65+Math.random()*1.7
    }
  }

  private vinylLead(time:number,frequency:number,length:number,filter:AudioNode) {
    const ctx=this.context!
    const vibrato=ctx.createOscillator()
    vibrato.frequency.value=4.6
    const depth=ctx.createGain()
    depth.gain.value=2.8
    vibrato.connect(depth)
    for(const [type,ratio,level] of [['triangle',.998,.071],['sine',2.003,.021]] as const){
      const voice=ctx.createOscillator()
      voice.type=type
      voice.frequency.value=frequency*ratio
      depth.connect(voice.detune)
      voice.connect(this.envelope(time,length,level,filter))
      voice.start(time);voice.stop(time+length+.02)
    }
    vibrato.start(time);vibrato.stop(time+length+.025)
    vibrato.onended=()=>{vibrato.disconnect();depth.disconnect()}
  }

  private pauseMusic() {
    if(!this.vinyl||!this.context)return
    const {bus,filter,delay,feedback,noise}=this.vinyl
    const now=this.context.currentTime
    bus.gain.setTargetAtTime(0,now,.025)
    noise.stop(now+.14)
    window.setTimeout(()=>{
      noise.disconnect();filter.disconnect();delay.disconnect();feedback.disconnect();bus.disconnect()
    },180)
    this.vinyl=undefined
  }

  private updateSleigh(progress: number) {
    const ctx = this.context!
    if (!this.sleigh) {
      const noise = ctx.createBufferSource()
      noise.buffer = this.noise!
      noise.loop = true
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = 438
      filter.Q.value = .58
      const wind = ctx.createGain()
      wind.gain.value = 0
      const pan = ctx.createStereoPanner()
      noise.connect(filter).connect(wind).connect(pan).connect(this.output!)
      noise.start()
      this.sleigh = { noise, wind, pan, beat: -1 }
    }
    const voice = this.sleigh
    const near = Math.sin(Math.PI*Math.min(1, Math.max(0, progress))) ** 1.65
    voice.pan.pan.setTargetAtTime((progress*2-1)*.84,ctx.currentTime,.11)
    voice.wind.gain.setTargetAtTime(near*.061,ctx.currentTime,.14)
    const beat = Math.floor(progress*30)
    if (beat !== voice.beat) {
      voice.beat = beat
      const notes = [784, 988, 1174.66, 880, 1318.51]
      this.bell(ctx.currentTime+.014,notes[beat%notes.length],.22+near*.23,.010+near*.057,voice.pan)
      if (beat%3===1) this.bell(ctx.currentTime+.087,notes[(beat+2)%notes.length],.32,.007+near*.033,voice.pan)
    }
  }

  private stopSleigh() {
    if (!this.sleigh || !this.context) return
    const { noise, wind, pan } = this.sleigh
    wind.gain.setTargetAtTime(0,this.context.currentTime,.035)
    noise.onended = () => pan.disconnect()
    noise.stop(this.context.currentTime+.17)
    this.sleigh = undefined
  }

  get audible() { return this.enabled }

  setBackgrounded(hidden:boolean) {
    this.backgrounded=hidden
    const context=this.context
    if(!context||context.state==='closed')return
    void (hidden ? context.suspend() : context.resume()).catch(()=>{})
  }

  prime() {
    if (this.backgrounded || !this.enabled || typeof AudioContext === 'undefined' || navigator.userActivation?.isActive === false) return
    try {
      if (!this.context) {
        const context = new AudioContext()
        const output = context.createGain()
        output.gain.value = 0.36
        const compressor = context.createDynamicsCompressor()
        compressor.threshold.value = -14
        output.connect(compressor).connect(context.destination)
        this.context = context
        this.output = output
        const buffer = context.createBuffer(1, Math.floor(context.sampleRate * .4), context.sampleRate)
        const samples = buffer.getChannelData(0)
        for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
        this.noise = buffer
      }
      if (this.context.state !== 'running' && !this.unlock) {
        this.unlock = this.context.resume().catch(() => {}).finally(() => { this.unlock = undefined })
      }
    } catch {
      // A browser without usable audio can still run the scene.
    }
  }

  toggle() {
    this.enabled = !this.enabled
    if (this.enabled) this.prime()
    if (this.context && this.output) {
      this.output.gain.setTargetAtTime(this.enabled ? .36 : 0, this.context.currentTime, .018)
    }
    return this.enabled
  }

  play(sound: Sound) {
    if (!this.enabled) return
    const pending = this.unlock
    if (pending && this.context?.state !== 'running') {
      void pending.then(() => { if (this.enabled) this.schedule(sound) })
    } else {
      this.schedule(sound)
    }
  }

  private schedule(sound: Sound) {
    const context = this.context
    if (this.backgrounded || !context || context.state !== 'running') return
    const t = context.currentTime + .011
    switch (sound) {
      case 'gift':
        this.noisePop(t, .17, 780, .19)
        this.tone(t, 156, 66, .16, .15)
        const arpeggio = [392, 523.25, 659.25, 783.99, 1046.5]
        arpeggio.forEach((note, i) => this.bell(t + .058 * i, note, .32, .13 - .011 * i))
        break
      case 'heart':
        this.bell(t, 880, .25, .15)
        this.bell(t + .10, 659.25, .37, .14)
        break
      case 'tree':
        const bells = [960, 1318.5, 1108.7, 1568, 1046.5]
        bells.forEach((note, i) =>
          this.bell(t + .044 * i + Math.random() * .023, note, .24, .071))
        break
      case 'blanket':
        this.noisePop(t, .13, 460, .052)
        this.tone(t + .025, 430, 630, .15, .087)
        break
      case 'drawer':
        this.noisePop(t, .14, 570, .08)
        this.tone(t + .06, 280, 425, .12, .075, 'triangle')
        break
      case 'toy':
        this.tone(t, 350, 630, .14, .15, 'triangle')
        this.bell(t + .09, 784, .17, .11)
        break
      case 'gravity-on':
      case 'gravity-off': {
        const on = sound === 'gravity-on'
        this.tone(t, on ? 53 : 116, on ? 104 : 48, .66, .21)
        this.tone(t + .035, on ? 92 : 178, on ? 151 : 73, .46, .12, 'triangle')
        break
      }
      case 'warp': {
        this.releaseWarp()
        const bus=context.createGain()
        bus.connect(this.output!)
        this.warpBus=bus
        this.tone(t,29,124,1.82,.22,'triangle',bus)
        this.tone(t+.32,65,262,1.52,.12,'sine',bus)
        this.tone(t+1.17,122,371,.69,.09,'triangle',bus)
        this.tone(t+1.80,207,96,.31,.08,'sine',bus)
        this.tone(t+2.29,106,29,1.21,.27,'triangle',bus)
        this.tone(t+2.32,259,83,.88,.12,'sine',bus)
        this.bell(t+2.37,659,.62,.064,bus)
        window.setTimeout(()=>{if(this.warpBus===bus)this.releaseWarp()},3650)
        break
      }
      case 'wish':
        [1046.5,1396.91,1760].forEach((note,i)=>this.bell(t+i*.093,note,.47,.076-i*.011))
        break
      case 'cocoa':
        this.tone(t,235,410,.18,.105)
        this.tone(t+.09,348,590,.14,.075)
        break
      case 'droplet':
        this.tone(t,1080,543,.115,.124)
        this.bell(t+.036,784,.22,.058)
        break
      case 'lamp':
        this.noisePop(t,.044,1930,.091)
        this.tone(t+.013,570,420,.085,.065)
        break
      case 'privacy-shutter':
        this.tone(t,88,34,.63,.18,'triangle')
        this.noisePop(t,.28,310,.11)
        this.tone(t+.36,63,38,.22,.13)
        break
      case 'privacy-curtain':
        this.noisePop(t,.34,920,.064)
        this.noisePop(t+.22,.34,540,.043)
        break
      case 'shutter':
        this.noisePop(t,.071,3600,.19)
        this.noisePop(t+.081,.055,2870,.14)
        break
      case 'celebrate': {
        const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51]
        chord.forEach((note, i) => this.bell(t+.042*i,note,.53,.095-.008*i))
        this.bell(t+.38,1046.5,.47,.063)
        this.bell(t+.50,1567.98,.39,.041)
        break
      }
      case 'scan':
        this.tone(t, 620, 960, .10, .12)
        this.bell(t + .071, 1244.5, .19, .076)
        break
    }
  }

  private releaseWarp() {
    if(!this.warpBus||!this.context)return
    const bus=this.warpBus
    bus.gain.setTargetAtTime(0,this.context.currentTime,.028)
    window.setTimeout(()=>bus.disconnect(),160)
    this.warpBus=undefined
  }

  private bell(t: number, frequency: number, duration: number, level: number, bus: AudioNode = this.output!) {
    this.tone(t, frequency, frequency, duration, level, 'sine', bus)
    this.tone(t + .002, frequency * 2.08, frequency * 2.05, duration * .52, level * .22, 'sine', bus)
    this.tone(t, frequency * 2.72, frequency * 2.72, duration * .30, level * .095, 'sine', bus)
  }

  private tone(time: number, from: number, to: number, duration: number, level: number, type: OscillatorType = 'sine', bus: AudioNode = this.output!) {
    const context = this.context!
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.setValueAtTime(from, time)
    oscillator.frequency.exponentialRampToValueAtTime(to, time + duration * .82)
    oscillator.connect(this.envelope(time, duration, level, bus))
    oscillator.start(time)
    oscillator.stop(time + duration + .02)
  }

  private noisePop(time: number, duration: number, frequency: number, level: number, bus: AudioNode = this.output!) {
    const context = this.context!
    const sample = context.createBufferSource()
    sample.buffer = this.noise!
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(frequency * 1.5, time)
    filter.frequency.exponentialRampToValueAtTime(frequency * .36, time + duration)
    sample.connect(filter).connect(this.envelope(time, duration, level, bus))
    sample.start(time)
    sample.stop(time + duration + .02)
  }

  private envelope(time: number, duration: number, level: number, bus: AudioNode = this.output!) {
    const gain = this.context!.createGain()
    gain.gain.setValueAtTime(.0001, time)
    gain.gain.exponentialRampToValueAtTime(level, time + .013)
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration)
    gain.connect(bus)
    return gain
  }
}
