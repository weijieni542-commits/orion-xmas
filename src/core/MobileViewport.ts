export class MobileViewport {
  readonly mobile = matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent))
  rotated = false
  private layoutWidth=0
  private layoutHeight=0

  constructor(private readonly root: HTMLElement) {
    if (!this.mobile) return
    root.classList.add('touch-viewport')
    document.documentElement.classList.add('mobile-page')
    window.addEventListener('resize',()=>this.sync())
    this.sync()
  }

  sync() {
    if (!this.mobile) return
    const {innerWidth,innerHeight}=window
    if(innerWidth===this.layoutWidth&&innerHeight<this.layoutHeight-100&&
       document.querySelector('.upright-greeting[open]'))return
    this.layoutWidth=innerWidth
    this.layoutHeight=innerHeight
    this.rotated=innerHeight>innerWidth
    this.root.classList.toggle('forced-landscape',this.rotated)
    this.root.style.setProperty('--screen-width',innerWidth+'px')
    this.root.style.setProperty('--screen-height',innerHeight+'px')
  }

  bindKeyboardRecovery(restore: () => void) {
    if(!this.mobile)return ()=>{}
    const layout=document.documentElement
    const visual=window.visualViewport
    let early=0, late=0, settlingUntil=0
    let keyboardWasOpen=false
    const isTextControl=(element:EventTarget|null)=>
      element instanceof HTMLTextAreaElement ||
      (element instanceof HTMLInputElement && !element.readOnly && /^(text|search|email|url|tel|password|number)$/.test(element.type))
    const updateEditor=()=>{
      layout.style.setProperty('--editor-x',((visual?.offsetLeft??0)+(visual?.width??window.innerWidth)/2)+'px')
      layout.style.setProperty('--editor-y',((visual?.offsetTop??0)+(visual?.height??window.innerHeight)/2)+'px')
      layout.style.setProperty('--editor-height',(visual?.height??window.innerHeight)+'px')
    }
    const recover=()=>{
      settlingUntil=performance.now()+500
      clearTimeout(early)
      clearTimeout(late)
      const sync=()=>{
        if(isTextControl(document.activeElement)&&keyboardWasOpen)return
        window.scrollTo(0,0)
        this.sync()
        updateEditor()
        restore()
      }
      early=window.setTimeout(()=>{early=0;sync()},50)
      late=window.setTimeout(()=>{late=0;sync()},250)
    }
    const viewportChanged=()=>{
      updateEditor()
      const keyboardOpen=!!visual && Math.max(this.layoutHeight,window.innerHeight)-visual.height>100
      const keyboardClosed=keyboardWasOpen&&!keyboardOpen
      keyboardWasOpen=keyboardOpen
      if(keyboardClosed||(!keyboardOpen&&!early&&!late&&performance.now()<settlingUntil))recover()
    }
    document.addEventListener('blur',event=>{
      if(isTextControl(event.target))recover()
    },true)
    visual?.addEventListener('resize',viewportChanged)
    visual?.addEventListener('scroll',viewportChanged)
    updateEditor()
    return recover
  }

  point(pointer: { clientX: number; clientY: number }, bounds: DOMRect) {
    const { clientX, clientY } = pointer
    return this.rotated
      ? { x: clientY - bounds.top, y: bounds.right - clientX, width: bounds.height, height: bounds.width }
      : { x: clientX - bounds.left, y: clientY - bounds.top, width: bounds.width, height: bounds.height }
  }
}
