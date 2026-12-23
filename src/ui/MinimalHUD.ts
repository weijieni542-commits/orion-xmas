import type { CameraMode } from '../core/CameraController'

type Action = 'fly' | 'gravity' | 'scan' | 'reset' | 'sound'

export class MinimalHUD {
  private readonly root: HTMLElement
  private readonly status: HTMLElement
  private readonly buttons: Record<Action, HTMLButtonElement>
  private readonly hint: HTMLElement
  private readonly action: HTMLElement
  private readonly reticle: HTMLElement

  constructor(container: HTMLElement, actions: Record<Action, () => void>, mobile: boolean) {
    const root = document.createElement('div')
    this.root = root
    root.className = 'hud'
    root.innerHTML = `
      <header class="identity">
        <span class="orbit" aria-hidden="true"></span>
        <div><h1>ORION<span>–</span>XMAS</h1><p>深空生活舱</p></div>
      </header>
      <div class="status" role="status"><span aria-hidden="true"></span><strong></strong></div>
      <p class="hud-shortcut">按 <b>H</b> 隐藏界面</p>
      <div class="controls">
        <div class="control-bar" role="toolbar" aria-label="舱室控制">
          <button type="button" data-action="fly" aria-keyshortcuts="F"><kbd aria-hidden="true">F</kbd><span></span></button>
          <button type="button" data-action="gravity" aria-keyshortcuts="G" aria-pressed="false"><kbd aria-hidden="true">G</kbd><span>全舱失重</span></button>
          <button type="button" data-action="scan" aria-keyshortcuts="X" aria-pressed="false"><kbd aria-hidden="true">X</kbd><span>工程线框</span></button>
          <button type="button" data-action="reset" aria-keyshortcuts="R"><kbd aria-hidden="true">R</kbd><span>重置彩蛋</span></button>
          <button type="button" data-action="sound" aria-keyshortcuts="M" aria-label="音效" aria-pressed="true"><kbd aria-hidden="true">M</kbd><span>音效开</span></button>
        </div>
        <p class="hint"></p>
      </div>
      <p class="action-hint" hidden></p>
      <div class="reticle" aria-hidden="true"></div>
    `
    this.status = root.querySelector('.status strong')!
    this.hint = root.querySelector('.hint')!
    this.action = root.querySelector('.action-hint')!
    this.reticle = root.querySelector('.reticle')!
    const toolbar = root.querySelector<HTMLElement>('.control-bar')!
    const buttons = [...toolbar.querySelectorAll('button')]
    this.buttons = Object.fromEntries(buttons.map(button => [button.dataset.action, button])) as typeof this.buttons
    for (const [i, button] of buttons.entries()) {
      button.tabIndex = i === 0 ? 0 : -1
      button.addEventListener('click', actions[button.dataset.action as Action])
      button.addEventListener('focus', () => {
        buttons.forEach(item => { item.tabIndex = item === button ? 0 : -1 })
      })
    }
    toolbar.addEventListener('keydown', event => {
      const order = [...toolbar.querySelectorAll('button')].filter(button => !button.disabled)
      const index = order.indexOf(document.activeElement as HTMLButtonElement)
      const directions: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }
      const direction = directions[event.key]
      if (direction === undefined && event.key !== 'Home' && event.key !== 'End') return
      event.preventDefault()
      event.stopPropagation()
      const next = direction !== undefined ? (index + direction + order.length) % order.length
        : event.key === 'Home' ? 0 : order.length - 1
      order[next]?.focus()
    })
    if(mobile){
      const menu=document.createElement('button')
      menu.type='button'
      menu.className='mobile-menu'
      menu.textContent='☰'
      menu.setAttribute('aria-label','功能菜单')
      menu.setAttribute('aria-controls','mobile-control-bar')
      menu.setAttribute('aria-expanded','false')
      toolbar.id='mobile-control-bar'
      toolbar.hidden=true
      this.buttons.sound.tabIndex=0
      toolbar.after(menu,this.buttons.sound)
      const setOpen=(open:boolean)=>{
        toolbar.hidden=!open
        menu.setAttribute('aria-expanded',String(open))
      }
      menu.addEventListener('click',()=>setOpen(toolbar.hasAttribute('hidden')))
      root.addEventListener('keydown',event=>{
        if(event.key==='Escape'&&!toolbar.hidden){
          setOpen(false)
          menu.focus()
        }
      })
      document.addEventListener('pointerdown',event=>{
        if(event.target!==menu&&!toolbar.contains(event.target as Node))setOpen(false)
      })
    }
    container.append(root)
    this.setMode('cabin')
  }

  toggleVisibility() {
    const hidden=!this.root.hidden
    this.setHidden(hidden)
    return hidden
  }

  setHidden(hidden:boolean) {
    this.root.hidden = hidden
    if (this.root.hidden) this.root.querySelector<HTMLElement>('.hud-shortcut')!.hidden = true
    if (this.root.hidden && this.root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
  }

  setToggle(action: 'gravity' | 'scan' | 'sound', active: boolean) {
    const button = this.buttons[action]
    button.setAttribute('aria-pressed', String(active))
    if (action === 'sound') button.querySelector('span')!.textContent = active ? '音效开' : '音效关'
  }

  setAction(label: string, locked: boolean) {
    if (this.action.textContent !== label) this.action.textContent = label
    this.action.hidden = !label
    this.reticle.classList.toggle('active', locked && Boolean(label))
  }

  setMode(mode: CameraMode) {
    this.status.textContent = { cabin: '舱内巡航', eva: '舱外飞行', returning: '正在返回舱内' }[mode]
    this.status.parentElement!.dataset.mode = mode
    const button = this.buttons.fly
    button.querySelector('span')!.textContent = mode === 'cabin' ? '飞出深空' : '返回舱内'
    button.disabled = mode === 'returning'
    if (button.tabIndex === 0 && button.disabled) {
      button.tabIndex = -1
      this.buttons.gravity.tabIndex = 0
    }
    this.hint.textContent = mode === 'cabin'
      ? 'WASD 移动 · 拖拽旋转 · 点击空处锁定视角'
      : 'WASD 飞行 · Q 下降 / E 上升 · Esc 解锁视角'
  }
}
