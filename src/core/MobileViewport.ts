export class MobileViewport {
  readonly mobile = matchMedia('(pointer: coarse)').matches ||
    (navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent))
  rotated = false

  constructor(root: HTMLElement) {
    if (!this.mobile) return
    root.classList.add('touch-viewport')
    const resize = () => {
      this.rotated = window.innerHeight > window.innerWidth
      root.classList.toggle('forced-landscape', this.rotated)
    }
    window.addEventListener('resize', resize)
    resize()
  }

  point(pointer: { clientX: number; clientY: number }, bounds: DOMRect) {
    const { clientX, clientY } = pointer
    return this.rotated
      ? { x: clientY - bounds.top, y: bounds.right - clientX, width: bounds.height, height: bounds.width }
      : { x: clientX - bounds.left, y: clientY - bounds.top, width: bounds.width, height: bounds.height }
  }
}
