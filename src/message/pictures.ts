export interface Picture { id: number; blob: Blob; small: HTMLCanvasElement }

const SIDE = 1920
const LIMIT = 1_500_000
let last = 0

function draw(from: CanvasImageSource, w: number, h: number, side: number): HTMLCanvasElement {
  const scale = Math.min(1, side / Math.max(w, h))
  const to = document.createElement('canvas')
  to.width = Math.max(1, Math.round(w * scale))
  to.height = Math.max(1, Math.round(h * scale))
  const pen = to.getContext('2d')
  if (!pen) throw new Error('no canvas')
  pen.fillStyle = '#fff'
  pen.fillRect(0, 0, to.width, to.height)
  pen.drawImage(from, 0, 0, to.width, to.height)
  return to
}
const jpeg = (from: HTMLCanvasElement, quality: number) => new Promise<Blob>((ok, no) => from.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', quality))

/** Draws the picture again, small enough to mail. This also drops the place and camera that a photo carries inside. */
export async function prepare(file: Blob): Promise<Picture> {
  const bitmap = await createImageBitmap(file)
  try {
    let blob: Blob | null = null
    for (const [side, quality] of [[SIDE, 0.86], [SIDE, 0.7], [1280, 0.7]] as const) {
      blob = await jpeg(draw(bitmap, bitmap.width, bitmap.height, side), quality)
      if (blob.size <= LIMIT) break
    }
    if (!blob || blob.size > LIMIT) throw new Error('too big')
    return { id: ++last, blob, small: draw(bitmap, bitmap.width, bitmap.height, 240) }
  } finally { bitmap.close() }
}
