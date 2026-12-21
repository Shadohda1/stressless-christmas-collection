// Check file size and declared dimensions before asking the browser to decode.
export function imageSize(type, bytes) {
  const view = new DataView(bytes)
  const u8 = i => view.getUint8(i)
  const u16 = i => view.getUint16(i)
  const u32 = i => view.getUint32(i)
  let w,h
  if (type==='image/png' && u32(0)===0x89504e47 && u32(4)===0x0d0a1a0a && u32(8)===13 && u32(12)===0x49484452) {
    w = u32(16)
    h = u32(20)
    let i = 8
    while (i+12<=view.byteLength) {
      if (u32(i+4)===0x6163544c) throw Error('Animated image')
      i += u32(i)+12
    }
  } else if (type==='image/jpeg' && u16(0)===0xffd8) {
    let i = 2
    while (i+9<view.byteLength && u8(i)===0xff) {
      if ([0xc0,0xc1,0xc2].includes(u8(i+1))) {
        h = u16(i+5)
        w = u16(i+7)
        break
      }
      if (u16(i+2)<2) break
      i += u16(i+2)+2
    }
  }
  if (!w || !h || w>8000 || h>8000 || w*h>16000000) throw Error('Unsupported image')
  return {w,h}
}
export async function inspect(file) {
  if (file.size>3000000) throw Error('Too large')
  imageSize(file.type,await file.arrayBuffer())
  const img = new Image()
  img.alt = 'Your attachment for this review only'
  img.src = URL.createObjectURL(file)
  try { await img.decode() } finally { URL.revokeObjectURL(img.src) }
  return img
}
