// Smaller and smaller copies of a picture, each half the one before, so the GPU can
// draw it at any size without speckle. Expects premultiplied RGBA.
// It takes a breath after each few rows, so the page can go on drawing meanwhile.
export async function levelsOf({ data, width, height }, least = 12) {
  const levels = [{ data, width, height }]
  while (width > least * 2 && height > least * 2) {
    const source = data
    const row = width * 4
    width >>= 1
    height >>= 1
    data = new Uint8ClampedArray(width * height * 4)
    for (let y = 0, o = 0; y < height; y++) {
      if (y && y % 90 === 0) await breath()
      for (let x = 0; x < width; x++) {
        const at = y * 2 * row + x * 8
        for (let k = 0; k < 4; k++, o++) {
          data[o] = (source[at + k] + source[at + k + 4] + source[at + k + row] + source[at + k + row + 4]) / 4
        }
      }
    }
    levels.push({ data, width, height })
  }
  return levels
}
// Lets the page draw a frame before the work goes on.
export const breath = () => new Promise((resolve) => setTimeout(resolve))

export function premultiply({ data, width, height }) {
  const out = new Uint8ClampedArray(data)
  for (let i = 0; i < out.length; i += 4) {
    const alpha = out[i + 3] / 255
    if (alpha === 1) continue
    out[i] *= alpha
    out[i + 1] *= alpha
    out[i + 2] *= alpha
  }
  return { data: out, width, height }
}
