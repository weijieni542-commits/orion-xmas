import type { CameraController, CameraMode } from '../core/CameraController'
import type { SceneManager } from '../core/SceneManager'
import type { GreetingCard } from '../scene/GreetingCard'
import type { MobileViewport } from '../core/MobileViewport'
import { clueDetails, clueLimit, decodeHunt, encodeHunt, type ClueNumber, type HuntClues } from './GiftHunt'

export class VoyageUI {
  private readonly extra: HTMLElement
  private readonly notice: HTMLElement
  private readonly preview: HTMLElement
  private readonly previewImage: HTMLImageElement
  private readonly dialog: HTMLDialogElement
  private noticeTimer = 0
  private previewTimer = 0
  private previewURL?: string
  private hunt?: { clues: HuntClues; key:string; unlocked:Set<ClueNumber> }
  private capsule?: HTMLButtonElement
  private readonly clueTimers = new Map<ClueNumber, number>()
  private readonly pendingClues: ClueNumber[] = []
  private hudHidden = false
  private readonly curtainHint?: HTMLElement
  private readonly explorationHint?: HTMLElement
  private explorationTimer=0
  private lookRotation?:number

  constructor(
    private readonly app: HTMLElement,
    private readonly camera: CameraController,
    private readonly greeting: GreetingCard,
    capture: () => void,
    private readonly playClue: (clue: ClueNumber) => void,
    private readonly viewport: MobileViewport,
    private readonly onEditorClosed: () => void,
  ) {
    this.extra = document.createElement('div')
    this.extra.className='voyage-ui'
    this.extra.innerHTML=`
      <div class="voyage-notice" role="status" hidden></div>
      <button class="voyage-camera" type="button" aria-label="保存太空拍立得" aria-keyshortcuts="P" title="保存太空拍立得 [P]"><span aria-hidden="true"></span></button>
      <details class="viewpoints" open>
        <summary>机位</summary>
        <div aria-label="观赏机位" role="group">
          <button type="button" title="舱内全景 [1]" aria-label="舱内全景" aria-keyshortcuts="1">1</button>
          <button type="button" title="圣诞树 [2]" aria-label="圣诞树近景" aria-keyshortcuts="2">2</button>
          <button type="button" title="书桌与留声机 [3]" aria-label="书桌与留声机" aria-keyshortcuts="3">3</button>
          <button type="button" title="床铺与贺卡 [4]" aria-label="床铺与贺卡" aria-keyshortcuts="4">4</button>
          <button type="button" title="舱外航拍 [5]" aria-label="舱外航拍" aria-keyshortcuts="5">5</button>
        </div>
      </details>
      <div class="touch-flight" hidden>
        <div class="touch-stick" aria-label="移动摇杆"><span></span></div>
        <div class="touch-elevation" hidden>
          <button type="button" aria-label="上升">↑</button><button type="button" aria-label="下降">↓</button>
        </div>
      </div>
      <div class="capture-preview" role="status" hidden><img alt=""><span>已保存太空纪念照</span></div>
    `
    app.querySelector('.hud')?.append(this.extra)
    this.notice=this.extra.querySelector('.voyage-notice')!
    this.preview=this.extra.querySelector('.capture-preview')!
    this.previewImage=this.preview.querySelector('img')!
    const photo=this.extra.querySelector<HTMLButtonElement>('.voyage-camera')!
    photo.addEventListener('click',capture)
    if(viewport.mobile){
      photo.replaceChildren('保存太空拍立得')
      app.querySelector('.control-bar')?.append(photo)
    }
    this.extra.querySelectorAll('.viewpoints button').forEach((button,i)=>button.addEventListener('click',()=>this.go(i)))
    this.bindTouch()
    if(viewport.mobile){
      this.curtainHint=document.createElement('span')
      this.curtainHint.className='curtain-hint'
      this.curtainHint.textContent='可开启窗帘'
      this.curtainHint.hidden=true
      this.explorationHint=document.createElement('p')
      this.explorationHint.className='exploration-hint'
      this.explorationHint.setAttribute('role','status')
      this.extra.append(this.curtainHint,this.explorationHint)
    }

    this.dialog=document.createElement('dialog')
    this.dialog.className='voyage-dialog'
    this.dialog.setAttribute('aria-labelledby','voyage-dialog-title')
    this.dialog.setAttribute('closedby','closerequest')
    if(!('closedBy' in HTMLDialogElement.prototype)){
      const outside=(event:MouseEvent)=>{
        const rect=this.dialog.getBoundingClientRect()
        return event.target===this.dialog&&(event.clientX<rect.left||event.clientX>rect.right||
          event.clientY<rect.top||event.clientY>rect.bottom)
      }
      let beganOutside=false
      this.dialog.addEventListener('pointerdown',event=>{beganOutside=outside(event)})
      this.dialog.addEventListener('click',event=>{if(beganOutside&&outside(event))this.dialog.close()})
    }
    this.dialog.addEventListener('close',()=>{
      if(this.dialog.classList.contains('greeting-editor')&&viewport.mobile){
        if(this.dialog.parentElement!==app)app.append(this.dialog)
        this.onEditorClosed()
      }
      this.camera.suspend(false)
      this.app.querySelector('canvas')?.focus({preventScroll:true})
      this.showPendingClue()
    })
    app.append(this.dialog)
    this.loadHunt(new URL(location.href))
  }

  get modalOpen() { return this.dialog.open }

  go(index:number) {
    this.camera.viewpoint(index)
    this.extra.querySelectorAll('.viewpoints button').forEach((button,i)=>button.classList.toggle('selected',i===index))
  }

  setMode(mode:CameraMode) {
    this.extra.querySelector<HTMLElement>('.touch-elevation')!.hidden=mode!=='eva'
  }

  setHidden(hidden:boolean) {
    this.hudHidden=hidden
    if(hidden){this.camera.setTouch(0,0);this.camera.setElevation(0)}
    else this.showPendingClue()
  }

  restoreTouchControls() {
    this.extra.querySelector<HTMLElement>('.touch-flight')!.hidden=false
    this.setHidden(false)
  }

  positionCurtainHint(projected?:{x:number;y:number;z:number}) {
    if(!this.curtainHint)return
    const visible=!!projected&&projected.z>-1&&projected.z<1&&Math.abs(projected.x)<.94&&Math.abs(projected.y)<.88
    this.curtainHint.hidden=!visible
    if(visible){
      this.curtainHint.style.left=((projected.x+1)*50)+'%'
      this.curtainHint.style.top=((1-projected.y)*50)+'%'
    }
  }

  introduceExploration() {
    this.clearExploration()
    this.showExplorationHint('尝试点击互动你所看到的一切',4500)
  }

  introduceLook() {
    this.clearExploration()
    if(!this.explorationHint)return
    this.explorationTimer=window.setTimeout(()=>{
      this.lookRotation=0
      this.showExplorationHint('尝试滑动屏幕左右环顾',5500)
    },600)
  }

  recordTouchRotation(radians:number) {
    if(this.lookRotation===undefined)return
    this.lookRotation+=radians
    if(this.lookRotation<Math.PI/12)return
    this.lookRotation=undefined
    clearTimeout(this.explorationTimer)
    this.explorationTimer=window.setTimeout(()=>this.clearExploration(),800)
  }

  private showExplorationHint(message:string,duration:number) {
    if(!this.explorationHint)return
    this.explorationHint.textContent=message
    this.explorationHint.classList.add('visible')
    this.explorationTimer=window.setTimeout(()=>this.clearExploration(),duration)
  }

  clearExploration() {
    clearTimeout(this.explorationTimer)
    this.lookRotation=undefined
    this.explorationHint?.classList.remove('visible')
  }

  private loadHunt(url:URL) {
    const params=url.searchParams
    const clues=decodeHunt(params.get('hunt'))
    const scope=params.get('edit')==='1' ? 'creator' : 'recipient'
    const key=clues ? 'orion-xmas:hunt:v2:'+JSON.stringify([
      scope,params.get('huntId'),params.get('to'),params.get('msg'),encodeHunt(clues),
    ]) : undefined
    if(key===this.hunt?.key)return
    this.clearClueTimers()
    this.capsule?.remove()
    this.capsule=undefined
    this.hunt=undefined
    if(!clues||!key)return
    const unlocked=new Set<ClueNumber>()
    try {
      const saved=localStorage.getItem(key)
      for(const number of [1,2] as const)if(saved?.includes(String(number)))unlocked.add(number)
    } catch { /* Progress remains available for this session. */ }
    this.hunt={clues,key,unlocked}
    const capsule=document.createElement('button')
    capsule.className='hunt-capsule'
    capsule.type='button'
    capsule.setAttribute('aria-haspopup','dialog')
    capsule.addEventListener('click',()=>this.openClues())
    this.capsule=capsule
    this.extra.append(capsule)
    this.updateCapsule()
  }

  private updateCapsule() {
    if(this.capsule&&this.hunt)this.capsule.textContent='🎁 礼物线索 '+this.hunt.unlocked.size+'/2'
  }

  private clearClueTimers() {
    for(const timer of this.clueTimers.values())window.clearTimeout(timer)
    this.clueTimers.clear()
    this.pendingClues.length=0
  }

  replayHunt() {
    this.clearClueTimers()
    if(!this.hunt)return
    this.hunt.unlocked.clear()
    try { localStorage.removeItem(this.hunt.key) } catch { /* In-memory progress is already cleared. */ }
    this.updateCapsule()
  }

  scheduleClue(number:ClueNumber) {
    const hunt=this.hunt
    if(!hunt||hunt.unlocked.has(number)||this.clueTimers.has(number))return
    this.clueTimers.set(number,window.setTimeout(()=>{
      this.clueTimers.delete(number)
      hunt.unlocked.add(number)
      try { localStorage.setItem(hunt.key,[...hunt.unlocked].join('')) } catch { /* Keep in-memory progress. */ }
      this.updateCapsule()
      this.pendingClues.push(number)
      this.showPendingClue()
    },number===1 ? 2500 : 1500))
  }

  private showPendingClue() {
    if(this.hudHidden||this.modalOpen)return
    const number=this.pendingClues.shift()
    if(number===undefined)return
    this.openClues(number)
    this.playClue(number)
  }

  private openClues(revealed?:ClueNumber) {
    if(!this.hunt||this.modalOpen)return
    this.dialog.className='voyage-dialog hunt-dialog'
    this.dialog.innerHTML=`
      <section class="voyage-dialog-body">
        <h2 id="voyage-dialog-title"></h2>
        <div data-clues></div>
        <div class="dialog-actions"><button type="button" data-close autofocus>关闭</button></div>
      </section>`
    this.dialog.querySelector('h2')!.textContent=revealed ? clueDetails[revealed].title : '礼物线索档案'
    const list=this.dialog.querySelector('[data-clues]')!
    for(const number of revealed ? [revealed] : [1,2] as const){
      const entry=document.createElement('section')
      entry.className='hunt-entry'
      const body=document.createElement('p')
      const unlocked=this.hunt.unlocked.has(number)
      if(!revealed){
        const title=document.createElement('h3')
        title.textContent='线索 '+number+(unlocked ? '' : ' · 信号加密中')
        entry.append(title)
      }
      body.textContent=unlocked ? this.hunt.clues[number===1 ? 'c1' : 'c2'] : clueDetails[number].hint
      entry.append(body)
      list.append(entry)
    }
    this.showDialog()
  }

  announce(message:string,duration=2300) {
    window.clearTimeout(this.noticeTimer)
    this.notice.textContent=message
    this.notice.hidden=false
    if(duration>0)this.noticeTimer=window.setTimeout(()=>{this.notice.hidden=true},duration)
  }

  openGreeting() {
    if(this.modalOpen)return
    const params=new URLSearchParams(location.search)
    if(params.get('edit')!=='1'&&['to','msg','hunt'].some(name=>params.has(name))){
      this.openRecipientGreeting()
      return
    }
    this.openGreetingEditor()
  }

  private openRecipientGreeting() {
    this.dialog.className='voyage-dialog recipient-greeting'
    this.dialog.innerHTML=`
      <article class="voyage-dialog-body postcard-body">
        <h2 id="voyage-dialog-title"></h2>
        <p class="postcard-message"></p>
        <button type="button" data-close autofocus>收起贺卡</button>
      </article>`
    this.dialog.querySelector('h2')!.textContent='To: '+(this.greeting.to.trim()||'远方的你')
    this.dialog.querySelector('.postcard-message')!.textContent=this.greeting.message.trim()||'愿你的圣诞夜温暖而明亮。'
    this.showDialog()
  }

  private openGreetingEditor() {
    this.dialog.className='voyage-dialog greeting-editor'
    if(this.viewport.mobile&&this.viewport.rotated){
      this.dialog.classList.add('upright-greeting')
    }
    this.dialog.innerHTML=`
      <section class="voyage-dialog-body">
        <h2 id="voyage-dialog-title">定制圣诞贺卡</h2>
        <p class="greeting-editor-note">仅基础网址可见；发出的专属链接将显示为横屏只读贺卡</p>
        <label>收件人（To）<input name="to" maxlength="96" autocomplete="off"${this.viewport.mobile?'':' autofocus'}></label>
        <label>祝福语（Message）<textarea name="msg" maxlength="240" rows="4"></textarea></label>
        <details class="hunt-fields">
          <summary>附带 2 条现实礼物寻宝线索（仅此链接可见）</summary>
          <label class="hunt-opt-in"><input type="checkbox" name="includeHunt"> 在专属链接中加入线索</label>
          <fieldset hidden>
            <label>线索 1（雪橇彩蛋触发）<textarea name="clue1" maxlength="${clueLimit}" rows="2"></textarea></label>
            <label>线索 2（集齐盲盒触发）<textarea name="clue2" maxlength="${clueLimit}" rows="2"></textarea></label>
          </fieldset>
        </details>
        <input class="share-address" aria-label="专属链接" readonly hidden>
        <p class="dialog-feedback" role="status"></p>
        <div class="dialog-actions">
          <button type="button" data-copy>生成并复制专属链接</button>
          <button type="button" data-default>恢复默认</button>
          <button type="button" data-close${this.viewport.mobile?' autofocus':''}>关闭</button>
        </div>
      </section>`
    const to=this.dialog.querySelector<HTMLInputElement>('[name=to]')!
    const msg=this.dialog.querySelector<HTMLTextAreaElement>('[name=msg]')!
    const include=this.dialog.querySelector<HTMLInputElement>('[name=includeHunt]')!
    const clue1=this.dialog.querySelector<HTMLTextAreaElement>('[name=clue1]')!
    const clue2=this.dialog.querySelector<HTMLTextAreaElement>('[name=clue2]')!
    const fields=this.dialog.querySelector('fieldset')!
    const link=this.dialog.querySelector<HTMLInputElement>('.share-address')!
    const feedback=this.dialog.querySelector<HTMLElement>('.dialog-feedback')!
    to.value=this.greeting.to
    msg.value=this.greeting.message
    include.checked=Boolean(this.hunt)
    fields.hidden=!include.checked
    clue1.value=this.hunt?.clues.c1??''
    clue2.value=this.hunt?.clues.c2??''
    include.addEventListener('change',()=>{fields.hidden=!include.checked})
    for(const input of [to,msg])input.addEventListener('input',()=>{
      this.greeting.set(to.value,msg.value)
      feedback.textContent=''
      link.hidden=true
    })
    this.dialog.querySelector('[data-default]')!.addEventListener('click',()=>{
      to.value='';msg.value=''
      this.greeting.set('','')
      history.replaceState(history.state,'',this.greeting.shareURL())
      feedback.textContent='已恢复默认贺卡'
      link.hidden=true
    })
    this.dialog.querySelector('[data-copy]')!.addEventListener('click',async()=>{
      const url=this.greeting.shareURL()
      url.searchParams.delete('edit')
      if(include.checked){
        const c1=clue1.value.trim(), c2=clue2.value.trim()
        if(!c1||!c2){
          feedback.textContent='请填写两条现实礼物线索'
          ;(c1 ? clue2 : clue1).focus()
          return
        }
        url.searchParams.set('hunt',encodeHunt({c1,c2}))
        const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join('')
        url.searchParams.set('huntId',id)
      }else{
        url.searchParams.delete('hunt')
        url.searchParams.delete('huntId')
      }
      const editorURL=new URL(url)
      editorURL.searchParams.set('edit','1')
      history.replaceState(history.state,'',editorURL)
      this.loadHunt(editorURL)
      try {
        await navigator.clipboard.writeText(url.href)
        feedback.textContent='已复制，可直接发给朋友'
      } catch {
        link.hidden=false
        link.value=url.href
        link.select()
        if(document.execCommand('copy'))feedback.textContent='已复制，可直接发给朋友'
        else feedback.textContent='链接已生成，可复制选中的网址'
      }
    })
    this.showDialog()
  }

  openPhoto(photo:HTMLCanvasElement,caption:string) {
    this.dialog.className='voyage-dialog photo-dialog'
    this.dialog.innerHTML=`
      <section class="voyage-dialog-body">
        <h2 id="voyage-dialog-title">太空拍立得</h2>
        <figure><img alt="宇航书桌抽屉中的太空照片"><figcaption></figcaption></figure>
        <button type="button" data-close autofocus>关闭</button>
      </section>`
    this.dialog.querySelector('img')!.src=photo.toDataURL('image/png')
    this.dialog.querySelector('figcaption')!.textContent=caption
    this.showDialog()
  }

  private showDialog() {
    const parent=this.dialog.classList.contains('upright-greeting') ? document.body : this.app
    if(this.dialog.parentElement!==parent)parent.append(this.dialog)
    this.dialog.querySelector('[data-close]')!.addEventListener('click',()=>this.dialog.close())
    this.camera.suspend(true)
    this.dialog.setAttribute('closedby','closerequest')
    this.dialog.showModal()
    // A tap that opened the dialog must finish before its backdrop accepts a tap.
    window.setTimeout(()=>{if(this.dialog.open)this.dialog.setAttribute('closedby','any')},140)
  }

  photograph(manager:SceneManager,region:string) {
    const surface=document.createElement('canvas')
    const w=1280,h=Math.round(w*manager.renderer.domElement.height/Math.max(1,manager.renderer.domElement.width))
    surface.width=w+104;surface.height=h+164
    const ctx=surface.getContext('2d')!
    ctx.fillStyle='#f4eada';ctx.fillRect(0,0,surface.width,surface.height)
    manager.capture(ctx,52,46,w,h)
    const vignette=ctx.createRadialGradient(52+w/2,46+h/2,Math.min(w,h)*.27,52+w/2,46+h/2,Math.hypot(w,h)*.55)
    vignette.addColorStop(0,'transparent');vignette.addColorStop(1,'#1b111659')
    ctx.fillStyle=vignette;ctx.fillRect(52,46,w,h)
    ctx.strokeStyle='#27213245';ctx.strokeRect(52,46,w,h)
    const date=new Date()
    const day=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'}).format(date)
    ctx.fillStyle='#483b41';ctx.textAlign='center'
    ctx.font='italic 34px "Segoe Print", "Microsoft YaHei", serif'
    ctx.fillText(`ORION-XMAS · ${region} · ${day}`,surface.width/2,h+111,surface.width-104)
    const flash=document.createElement('div')
    flash.className='capture-flash'
    this.extra.append(flash)
    const animation=flash.animate([{opacity:.62},{opacity:0}],{duration:360})
    animation.finished.finally(()=>flash.remove())
    surface.toBlob(blob=>{
      if(!blob)return
      const href=URL.createObjectURL(blob)
      const anchor=document.createElement('a')
      anchor.href=href
      anchor.download=`ORION-XMAS-${region}-${day.replace(/\D/g,'')}.png`
      anchor.click()
      if(this.previewURL)URL.revokeObjectURL(this.previewURL)
      this.previewURL=href
      this.previewImage.src=href
      this.preview.hidden=false
      window.clearTimeout(this.previewTimer)
      this.previewTimer=window.setTimeout(()=>{
        this.preview.hidden=true
        this.previewImage.removeAttribute('src')
        URL.revokeObjectURL(href)
        this.previewURL=undefined
      },2000)
    },'image/png')
  }

  private bindTouch() {
    const panel=this.extra.querySelector<HTMLElement>('.touch-flight')!
    const coarse=window.matchMedia('(pointer: coarse)')
    if(this.viewport.mobile||coarse.matches||navigator.maxTouchPoints>0)panel.hidden=false
    window.addEventListener('pointerdown',event=>{if(event.pointerType==='touch')panel.hidden=false},{passive:true})
    const stick=panel.querySelector<HTMLElement>('.touch-stick')!,handle=stick.querySelector('span')!
    let pointer:number|undefined
    const move=(event:PointerEvent)=>{
      if(pointer!==event.pointerId)return
      const point=this.viewport.point(event,stick.getBoundingClientRect())
      const scale=this.viewport.mobile ? point.width*.24 : point.width*.37
      let x=(point.x-point.width/2)/scale,z=(point.height/2-point.y)/scale
      const length=Math.max(1,Math.hypot(x,z));x/=length;z/=length
      handle.style.transform=`translate(${x*scale}px,${-z*scale}px)`
      this.camera.setTouch(x,z)
    }
    stick.addEventListener('pointerdown',event=>{
      if(pointer!==undefined)return
      pointer=event.pointerId
      stick.setPointerCapture(pointer)
      move(event)
    })
    stick.addEventListener('pointermove',move)
    const stop=(event?:PointerEvent)=>{
      if(event&&event.pointerId!==pointer)return
      pointer=undefined;handle.style.transform='';this.camera.setTouch(0,0)
    }
    stick.addEventListener('pointerup',stop)
    stick.addEventListener('pointercancel',stop)
    stick.addEventListener('lostpointercapture',stop)
    if(this.viewport.mobile){
      window.addEventListener('resize',()=>stop())
      document.addEventListener('visibilitychange',()=>stop())
    }
    panel.querySelectorAll<HTMLButtonElement>('.touch-elevation button').forEach((button,i)=>{
      button.addEventListener('pointerdown',event=>{
        button.setPointerCapture(event.pointerId)
        this.camera.setElevation(i===0?1:-1)
      })
      for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>this.camera.setElevation(0))
    })
  }
}
