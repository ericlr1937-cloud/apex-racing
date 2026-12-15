// Keep attribution inside the MP4 even when it leaves the garage. A top-level
// XMP UUID box after mdat leaves the muxer's fast-start chunk offsets intact.
export function movieBlob(buffer: ArrayBuffer, sound = true) {
  const parts: BlobPart[] = [buffer]
  if (document.body.classList.contains('replaying')) {
    const data = new TextEncoder().encode(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">' +
      '<dc:rights><rdf:Alt><rdf:li xml:lang="x-default">' +
      'F1 2025 McLaren MCL39 by shunqi https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34 ' +
      'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ - APEX close-up adaptation: reduced mesh, new rig, textures, driver and shading. ' +
      (sound ? 'Brazil 2007 field recordings by rfhache. F1.BR.06.RaceStart.wav https://freesound.org/people/rfhache/sounds/60051/ ' +
      'and F1 BR 07 2P MSBraking1turn.wav https://freesound.org/people/rfhache/sounds/44289/ ' +
      'CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ - excerpts edited and mixed by APEX.' : '') +
      '</rdf:li></rdf:Alt></dc:rights></rdf:Description></rdf:RDF></x:xmpmeta>',
    )
    const header = new Uint8Array([
      0, 0, 0, 0, 117, 117, 105, 100,
      0xbe, 0x7a, 0xcf, 0xcb, 0x97, 0xa9, 0x42, 0xe8,
      0x9c, 0x71, 0x99, 0x94, 0x91, 0xe3, 0xaf, 0xac,
    ])
    new DataView(header.buffer).setUint32(0, header.length + data.length)
    parts.push(header, data)
  }
  return new Blob(parts, { type: 'video/mp4' })
}
