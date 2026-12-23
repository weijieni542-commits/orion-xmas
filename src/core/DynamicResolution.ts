export class DynamicResolution {
  private elapsed = 0
  private frames = 0
  private fastWindows = 0
  private slowWindows = 0

  constructor(private readonly maximum: number) {}

  reset() {
    this.elapsed = 0
    this.frames = 0
    this.fastWindows = 0
    this.slowWindows = 0
  }

  sample(seconds: number, current: number) {
    if (seconds <= 0) return current
    this.elapsed += seconds
    this.frames++
    if (this.elapsed < 1.5) return current

    const fps = this.frames / this.elapsed
    this.elapsed = 0
    this.frames = 0
    this.fastWindows = fps > 55 ? this.fastWindows + 1 : 0
    this.slowWindows = fps < 42 ? this.slowWindows + 1 : 0
    if (this.slowWindows >= 2) {
      this.slowWindows = 0
      return Math.max(Math.min(1, this.maximum), current - .15)
    }
    if (this.fastWindows < 2) return current
    this.fastWindows = 0
    return Math.min(this.maximum, current + .1)
  }
}
