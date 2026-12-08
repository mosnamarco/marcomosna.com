import { InputError } from './input-error.ts'

// Container checks reject incomplete uploads; browser decoding additionally checks pixels before upload.
export function hasCompleteImage(bytes: Uint8Array, format: string): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const text = (offset: number, size: number) =>
    new TextDecoder().decode(bytes.subarray(offset, offset + size))
  try {
    if (format === 'png') {
      let offset = 8
      let header = false
      let pixels = false
      while (offset + 12 <= bytes.length) {
        const size = view.getUint32(offset)
        const end = offset + 12 + size
        if (end > bytes.length) return false
        const type = text(offset + 4, 4)
        let crc = 0xffffffff
        for (let i = offset + 4; i < end - 4; i++) {
          crc ^= bytes[i]
          for (let bit = 0; bit < 8; bit++)
            crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
        }
        if ((crc ^ 0xffffffff) >>> 0 !== view.getUint32(end - 4)) return false
        if (!header) {
          if (
            type !== 'IHDR' ||
            size !== 13 ||
            !view.getUint32(offset + 8) ||
            !view.getUint32(offset + 12)
          )
            return false
          header = true
        } else if (type === 'IHDR') return false
        if (type === 'IDAT' && size > 0) pixels = true
        if (type === 'IEND') return size === 0 && pixels && end === bytes.length
        offset = end
      }
    } else if (format === 'jpg') {
      let offset = 2
      let frame = false
      let scan = false
      while (offset < bytes.length) {
        if (bytes[offset++] !== 255) return false
        while (bytes[offset] === 255) offset++
        const marker = bytes[offset++]
        if (marker === 0xd9) return frame && scan && offset === bytes.length
        const size = view.getUint16(offset)
        if (size < 2 || offset + size > bytes.length) return false
        if ([0xc0, 0xc1, 0xc2].includes(marker)) {
          if (
            size < 8 ||
            !view.getUint16(offset + 3) ||
            !view.getUint16(offset + 5)
          )
            return false
          frame = true
        }
        offset += size
        if (marker === 0xda) {
          if (!frame || size < 6) return false
          const start = offset
          while (offset < bytes.length) {
            if (bytes[offset] !== 255) {
              offset++
              continue
            }
            const next = bytes[offset + 1]
            if (next === 0 || (next >= 0xd0 && next <= 0xd7)) {
              offset += 2
              continue
            }
            if (next === 255) {
              offset++
              continue
            }
            break
          }
          scan = scan || offset > start
        }
      }
    } else if (format === 'gif') {
      if (
        bytes.length < 13 ||
        !view.getUint16(6, true) ||
        !view.getUint16(8, true)
      )
        return false
      let offset = 13 + (bytes[10] & 128 ? 3 * 2 ** ((bytes[10] & 7) + 1) : 0)
      let frame = false
      const skipBlocks = () => {
        while (offset < bytes.length) {
          const size = bytes[offset++]
          if (!size) return true
          offset += size
        }
        return false
      }
      while (offset < bytes.length) {
        const kind = bytes[offset++]
        if (kind === 0x3b) return frame && offset === bytes.length
        if (kind === 0x21) {
          offset++
          if (!skipBlocks()) return false
        } else if (kind === 0x2c) {
          if (
            offset + 9 > bytes.length ||
            !view.getUint16(offset + 4, true) ||
            !view.getUint16(offset + 6, true)
          )
            return false
          const packed = bytes[offset + 8]
          offset += 9 + (packed & 128 ? 3 * 2 ** ((packed & 7) + 1) : 0)
          const codeSize = bytes[offset++]
          if (codeSize < 2 || codeSize > 8 || !bytes[offset] || !skipBlocks())
            return false
          frame = true
        } else return false
      }
    } else if (format === 'webp') {
      if (view.getUint32(4, true) + 8 !== bytes.length) return false
      let offset = 12
      let pixels = false
      while (offset + 8 <= bytes.length) {
        const type = text(offset, 4)
        const size = view.getUint32(offset + 4, true)
        const end = offset + 8 + size + (size % 2)
        if (end > bytes.length) return false
        if (
          type === 'VP8 ' &&
          size >= 10 &&
          bytes[offset + 11] === 0x9d &&
          bytes[offset + 12] === 1 &&
          bytes[offset + 13] === 0x2a
        )
          pixels = true
        if (type === 'VP8L' && size >= 5 && bytes[offset + 8] === 0x2f)
          pixels = true
        if (type === 'ANMF' && size > 24) pixels = true
        offset = end
      }
      return pixels && offset === bytes.length
    }
  } catch {
    return false
  }
  return false
}

export async function checkImageDecodes(
  file: File,
  decode: (
    file: File,
  ) => Promise<Pick<ImageBitmap, 'width' | 'height' | 'close'>> = (input) =>
    createImageBitmap(input),
) {
  try {
    const bitmap = await decode(file)
    try {
      if (!bitmap.width || !bitmap.height) throw new InputError('Empty image')
    } finally {
      bitmap.close()
    }
  } catch {
    throw new InputError(
      'This image could not be decoded. Choose a valid image and save again.',
    )
  }
}
