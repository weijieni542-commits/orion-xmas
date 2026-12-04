import * as T from 'three'

export class GreetingCard {
  private readonly canvas=document.createElement('canvas')
  readonly texture: T.CanvasTexture
  to: string
  message: string

  constructor() {
    this.canvas.width=512
    this.canvas.height=320
    this.texture=new T.CanvasTexture(this.canvas)
    this.texture.colorSpace=T.SRGBColorSpace
    this.texture.anisotropy=8
    const params=new URLSearchParams(window.location.search)
    this.to=(params.get('to')??'').slice(0,96)
    this.message=(params.get('msg')??'').slice(0,240)
    this.draw()
  }

  set(to:string,message:string) {
    this.to=to.slice(0,96)
    this.message=message.slice(0,240)
    this.draw()
  }

  shareURL() {
    const url=new URL(window.location.href)
    for(const [key,value] of [['to',this.to.trim()],['msg',this.message.trim()]]){
      if(value)url.searchParams.set(key,value)
      else url.searchParams.delete(key)
    }
    return url
  }

  private draw() {
    const ctx = this.canvas.getContext('2d')!
    ctx.fillStyle = '#182640'; ctx.fillRect(0, 0, 512, 320)
    ctx.strokeStyle = '#e5b66c'; ctx.lineWidth = 5; ctx.strokeRect(14, 14, 484, 292)
    ctx.fillStyle = '#f9dda1'; ctx.textAlign = 'center'
    const to = this.to.trim()
    const message = this.message.trim()
    ctx.font = 'bold 46px Georgia'
    ctx.fillText('Merry Christmas', 256, to || message ? 83 : 154)
    if (to || message) {
      const family = '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif'
      ctx.fillStyle = '#ffe9ba'
      if (to) {
        ctx.font = `bold 26px ${family}`
        ctx.fillText(`To ${fittingText(ctx, to.replace(/\s+/gu, ' ').slice(0, 96), 336)}`, 256, 124)
      }
      ctx.strokeStyle = '#986f49'
      ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.moveTo(133, 145); ctx.lineTo(379, 145); ctx.stroke()
      const copy = Array.from(message || '— from the Universe').slice(0, 240).join('')
      let lines: string[] = []
      for (const size of [27, 24, 21, 18]) {
        ctx.font = `${size}px ${family}`
        lines = wrapCard(ctx, copy, 416)
        if (lines.length <= 4) break
      }
      if (lines.length > 4) lines = [...lines.slice(0, 3), fittingText(ctx, lines.slice(3).join(' '), 409, true)]
      ctx.fillStyle = '#ffefce'
      const start = 218 - (lines.length - 1) * 15
      lines.forEach((line, i) => ctx.fillText(line, 256, start + i * 30))
    } else {
      ctx.font = 'bold 32px Georgia'
      ctx.fillText('— from the Universe', 256, 202)
    }
    for (let i = 0; i < 40; i++) {
      const y = i * 37 % 280 + 20
      const x = i * 103 % 460 + 26
      if (to || message ? y < 49 || y > 280 || x < 38 || x > 474 : y < 108 || y > 218) {
        ctx.fillRect(x, y, 3, 3)
      }
    }
    this.texture.needsUpdate=true
  }
}

function fittingText(ctx: CanvasRenderingContext2D, text: string, width: number, ellipsis = false) {
  if (!ellipsis && ctx.measureText(text).width <= width) return text
  const chars = Array.from(text)
  while (chars.length && ctx.measureText(chars.join('') + '…').width > width) chars.pop()
  return chars.join('').trimEnd() + '…'
}

function wrapCard(ctx: CanvasRenderingContext2D, message: string, width: number) {
  return message.split(/\r?\n/u).flatMap(paragraph => {
    const chunks = paragraph.match(/\s+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]|[^\s\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]+/gu) ?? []
    const lines: string[] = []
    let line = ''
    for (const token of chunks) {
      const parts = ctx.measureText(token).width <= width ? [token] : Array.from(token)
      for (const part of parts) {
        if (line && ctx.measureText(line + part).width > width) {
          lines.push(line.trimEnd())
          line = ''
        }
        line += line ? part : part.trimStart()
      }
    }
    return [...lines, line.trimEnd()]
  })
}
