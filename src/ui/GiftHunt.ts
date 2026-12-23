export type HuntClues = { c1: string; c2: string }
export type ClueNumber = 1 | 2

export const clueLimit = 240
export const clueDetails = {
  1: { title: '📡 深空加密信号 · 礼物线索 1/2', hint: '试试拉开书桌抽屉，寻找那枚发光的金色徽章' },
  2: { title: '🎁 最终坐标已破译 · 礼物线索 2/2', hint: '拆开舱内藏着的全部 4 个圣诞盲盒' },
} as const

export function encodeHunt(clues: HuntClues) {
  const bytes = new TextEncoder().encode(JSON.stringify(clues))
  return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
}

export function decodeHunt(encoded: string | null): HuntClues | undefined {
  if (!encoded || encoded.length > 24576) return
  try {
    const bytes = Uint8Array.from(atob(encoded), char => char.charCodeAt(0))
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    if (typeof value?.c1 !== 'string' || typeof value.c2 !== 'string') return
    const c1 = value.c1.trim(), c2 = value.c2.trim()
    if (c1 && c2 && c1.length <= clueLimit && c2.length <= clueLimit) return { c1, c2 }
  } catch {
    // A malformed share parameter leaves the ordinary experience active.
  }
}
