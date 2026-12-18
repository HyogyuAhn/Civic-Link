// Read SOF dimensions before decoding. A small compressed file can describe a very large canvas.
function frame(bytes: Uint8Array) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let pos = 2
  while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
    while (bytes[pos] === 0xff) pos++
    const marker = bytes[pos++]
    if (!marker || marker === 0xda || marker === 0xd9 || pos + 2 > bytes.length) return
    const size = view.getUint16(pos)
    if (size < 2 || pos + size > bytes.length) return
    if ([0xc0, 0xc1, 0xc2].includes(marker) && size >= 11)
      return { width: view.getUint16(pos + 5), height: view.getUint16(pos + 3) }
    pos += size
  }
}

// Return only the result string, never a filename, preview, EXIF or image data.
export async function checkPhotoFile(file: File) {
  if (!/\.jpe?g$/i.test(file.name)) return 'JPG 또는 JPEG 파일을 선택해 주세요.'
  if (file.size > 500 * 1024) return '500KB를 넘어요. 500KB 이하인 사진 파일이 필요해요.'
  try {
    const shape = frame(new Uint8Array(await file.arrayBuffer()))
    if (!shape) return 'JPEG 사진을 읽지 못했어요. 원본 파일을 확인하세요.'
    const { width, height } = shape
    const pixels = width + ' × ' + height + 'px'
    if (width < 395 || width > 431 || height < 507 || height > 550)
      return pixels + '예요. 가로 395~431px, 세로 507~550px이어야 해요.'
    const image = await createImageBitmap(file)
    const rotated = image.width !== width || image.height !== height
    image.close()
    if (rotated) return '파일에 저장된 사진 방향을 확인하세요. 세로 사진이 필요해요.'
    if (file.size > 500000) return pixels + '예요. 용량이 500KB 경계에 있어 공식 사이트에서 확인해 주세요.'
    return 'JPEG · ' + pixels + ' · ' + Math.ceil(file.size / 1000) + 'KB. 파일 조건에 맞아요. 얼굴과 배경은 외교부에서 확인하세요.'
  } catch {
    return '파일을 읽지 못했어요. 외교부 사진 검사를 이용하세요.'
  }
}
