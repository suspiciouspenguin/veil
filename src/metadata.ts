// Check the newly encoded bytes. Reject EXIF/XMP, embedded comments and
// non-standard app segments, including IPTC and JPEG preview extensions.
export function checkMetadata(data: ArrayBuffer): boolean {
  const buf = new DataView(data)
  const size = data.byteLength
  if (size < 12) return false
  if (buf.getUint32(0) === 0x89504e47 && buf.getUint32(4) === 0x0d0a1a0a) {
    for (let i = 8; i + 12 <= size;) {
      const len = buf.getUint32(i)
      const type = String.fromCharCode(...new Uint8Array(data, i + 4, 4))
      if (type === 'IEND') return len === 0 && i + 12 === size
      if (
        !['IHDR', 'IDAT', 'PLTE', 'sRGB', 'gAMA', 'pHYs', 'cHRM', 'iCCP', 'tRNS', 'cICP'].includes(type)
      )
        return false
      i += 12 + len
    }
  } else if (buf.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 4 <= size;) {
      if (buf.getUint8(i) !== 0xff) return false
      const type = buf.getUint8(i + 1)
      if (type === 0xda) return buf.getUint16(size - 2) === 0xffd9
      if (type === 0xfe || (type >= 0xe1 && type <= 0xef && type !== 0xe2)) return false
      const len = buf.getUint16(i + 2)
      if (len < 2 || i + 2 + len > size) return false
      if (type === 0xe0 && (len !== 16 || buf.getUint32(i + 4) !== 0x4a464946)) return false
      if (type === 0xe2 && (len < 16 || buf.getUint32(i + 4) !== 0x4943435f)) return false
      i += 2 + len
    }
  }
  return false
}
