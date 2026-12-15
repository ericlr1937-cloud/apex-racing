import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { point, stamp } from './track'
import { course, finish } from './race'

// All measurements are in the finish-line frame. These are art-directed
// fittings, not a survey. One moulding is shared by all twenty sockets.
const spacing = 0.661
const rowY = (row: number) => 5.86 + 0.424 * row
const front = .587
function lampCase(detailed: boolean) {
  const pieces: T.BufferGeometry[] = []
  function part(geo: T.BufferGeometry, tint: number) {
    const color = new T.Color(tint)
    const rgb = new Float32Array(geo.getAttribute('position').count * 3)
    for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i)
    geo.setAttribute('color', new T.BufferAttribute(rgb, 3))
    pieces.push(geo)
  }
  part(new T.BoxGeometry(.512, .416, .215).translate(0, 0, -.156), 0x363941)
  if (!detailed) {
    part(new T.CylinderGeometry(.196, .196, .069, 12).rotateX(Math.PI/2).translate(0,0,-.028), 0x17191d)
    return mergeGeometries(pieces)
  }
  part(new T.BoxGeometry(.49, .402, .04).translate(0, 0, -.043), 0x212429)
  part(new T.CylinderGeometry(.203, .208, .064, 40).rotateX(Math.PI / 2).translate(0, 0, -.02), 0x15171d)
  for (const [radius, width, depth, color] of [
    [.197, .007, .013, 0x454851], [.181, .016, .012, 0x16171c], [.166, .003, .017, 0x6a625e],
  ]) part(new T.TorusGeometry(radius, width, 6, 40).translate(0, 0, depth), color)
  // The visor stops at the horizontal midline to let drivers look up at the
  // lens. The top leading edge projects farther than the lower two corners.
  const hood = new T.CylinderGeometry(.194, .194, 1, 32, 1, true, -Math.PI/2, Math.PI)
  const v = hood.getAttribute('position')
  for (let i = 0; i < v.count; i++) {
    const y = v.getZ(i)
    v.setXYZ(i, v.getX(i), y, v.getY(i) > 0 ? .06 + .88*y : .012)
  }
  hood.computeVertexNormals()
  part(hood, 0x22252c)
  for (const x of [-.218, .218]) for (const y of [-.17, .17]) {
    part(new T.CylinderGeometry(.012, .013, .011, 6).rotateX(Math.PI/2).translate(x, y, -.017), 0x9da6ad)
  }
  return mergeGeometries(pieces)
}

// Both lens states use static textures. The live signal only changes
// two instance counts. No canvas redraws, texture uploads or point lights.
function optic(lit: boolean) {
  return stamp(256, 256, g => {
    g.translate(128, 128)
    const face = g.createRadialGradient(-14, -9, 0, 0, 0, 128)
    face.addColorStop(0, lit ? '#f9200c' : '#191a1e')
    face.addColorStop(.85, lit ? '#c00c04' : '#111317')
    face.addColorStop(1, lit ? '#510404' : '#08090c')
    g.fillStyle = face
    g.fillRect(-128,-128,256,256)
    for (let j = -10; j <= 10; j++) {
      for (let i = -10; i <= 10; i++) {
        const x = (i + (j & 1)/2)*13, y = j*11.3
        if (x*x + y*y > 116*116) continue
        g.beginPath()
        g.arc(x,y,5.55,0,2*Math.PI)
        g.fillStyle = lit ? '#ff310d' : '#39363a'
        g.fill()
        g.beginPath()
        g.arc(x,y,4.32,0,2*Math.PI)
        g.fillStyle = lit ? '#ff7a4b' : '#170e10'
        g.fill()
        g.fillStyle = lit ? '#ffdbaa' : '#795754'
        g.fillRect(x-2.3,y-2.8,lit ? 4.8 : 2.9,lit ? 4.6 : 1.9)
      }
    }
    const glass = g.createLinearGradient(0,-120,10,116)
    for (const [t, color] of [[0,'#00000091'],[.4,'#00000033'],[.57,'#acdae322'],
      [.61,'#ffe7bf56'],[.62,'#30302836'],[1,'#0e141b23']] as const) glass.addColorStop(t,color)
    g.fillStyle = glass
    g.globalAlpha = lit ? .18 : .92
    g.fillRect(-128,-128,256,256)
  })
}

export function signalBank(scene: T.Scene, zinc?: HTMLImageElement) {
  const rig = new T.Group()
  rig.name = 'Shanghai start signal'
  rig.position.copy(point(finish, 0))
  rig.rotation.y = course(finish).heading
  scene.add(rig)
  const finishMap = zinc && stamp(256, 256, g => {
    g.fillStyle = '#eeeeee'
    g.fillRect(0,0,256,256)
    g.globalAlpha = .54
    g.drawImage(zinc,0,0,256,256)
  })
  const alloy = new T.MeshStandardMaterial({
    vertexColors: true, map: finishMap ?? null, side: T.DoubleSide, roughness: .54, metalness: .34,
  })
  const casings = new T.InstancedMesh(lampCase(true), alloy, 20)
  const distant = new T.InstancedMesh(lampCase(false), alloy, 20)
  // Switch only the fittings. The active lenses survive the change of distance.
  const housing = new T.LOD()
  housing.addLevel(casings, 0)
  housing.addLevel(distant, 47, .08)
  const disc = new T.CircleGeometry(.165, 40)
  const unlit = new T.InstancedMesh(disc, new T.MeshBasicMaterial({map: optic(false)}), 20)
  const lit = new T.InstancedMesh(disc, new T.MeshBasicMaterial({
    map: optic(true), color: new T.Color(3.9, .28, .19),
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
  }), 10)
  const mist = stamp(128,128,g => {
    const glow = g.createRadialGradient(64,64,1,64,64,63)
    for (const [t, a] of [[0, .76], [.28, .44], [.43, .13], [.69, .036], [1, 0]]) {
      glow.addColorStop(t, 'rgba(255,29,7,' + a + ')')
    }
    g.fillStyle = glow
    g.fillRect(0,0,128,128)
  })
  const bloom = new T.InstancedMesh(new T.PlaneGeometry(1.04, 1.04), new T.MeshBasicMaterial({
    map: mist, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  }), 10)
  const pose = new T.Matrix4()
  for (let i = 0; i < 5; i++) for (let row = 0; row < 4; row++) {
    const x = (i-2)*spacing, y = rowY(row)
    casings.setMatrixAt(i*4+row, pose.makeTranslation(x,y,front))
    distant.setMatrixAt(i*4+row, pose)
    unlit.setMatrixAt(i*4+row, pose.makeTranslation(x,y,front+.018))
    if (row < 2) {
      lit.setMatrixAt(i*2+row, pose.makeTranslation(x,y,front+.024))
      bloom.setMatrixAt(i*2+row, pose.makeTranslation(x,y,front+.238))
    }
  }
  rig.add(housing, unlit, lit, bloom)
  // Compute these before the first frame, when both counts will be zero.
  for (const mesh of [lit,bloom]) {
    mesh.computeBoundingSphere()
    mesh.count = 0
  }
  return (columns: number) => {
    lit.count = bloom.count = columns*2
    lit.visible = bloom.visible = columns > 0
  }
}

export function bridgeFace(zinc?: HTMLImageElement) {
  return stamp(3072,192,g => {
    const steel = g.createLinearGradient(0,0,0,192)
    steel.addColorStop(0,'#111822')
    steel.addColorStop(.29,'#262832')
    steel.addColorStop(1,'#10141d')
    g.fillStyle = steel
    g.fillRect(0,0,3072,192)
    g.save()
    g.transform(1,0,-.36,1,0,0)
    g.fillStyle = '#941e23'
    g.fillRect(0,0,1112,192)
    g.fillRect(2029,0,1200,192)
    g.fillStyle = '#d63934'
    for (const x of [0,1080,2030,3100]) g.fillRect(x,0,24,192)
    g.restore()
    g.textAlign = 'center'
    g.fillStyle = '#ebe6d9'
    g.font = 'italic 900 109px "Arial Black", Arial, sans-serif'
    g.fillText('SHANGHAI', 1536, 134, 736)
    g.font = 'bold 85px "PingFang SC", "Microsoft YaHei", sans-serif'
    for (const x of [539,2533]) g.fillText('上海国际赛车场', x,125,792)
    if (zinc) {
      g.globalCompositeOperation = 'soft-light'
      g.globalAlpha = .34
      for (let i=0;i<16;i++) g.drawImage(zinc,192*i,0,192,192)
      g.globalAlpha = 1
      g.globalCompositeOperation = 'source-over'
    }
    for (let k=0; k<=3072; k+=256) {
      g.fillStyle='#0c0e1670'
      g.fillRect(k-1,0,2,192)
      g.fillStyle='#f1f1d941'
      g.fillRect(k+1,0,1,192)
      for (const y of [9,182]) g.fillRect(k+5,y,3,3)
    }
    const ao = g.createLinearGradient(0,0,0,192)
    ao.addColorStop(0,'#050711c0')
    ao.addColorStop(.13,'#05071100')
    ao.addColorStop(.94,'#05071100')
    ao.addColorStop(1,'#0507118b')
    g.fillStyle=ao
    g.fillRect(0,0,3072,192)
  })
}
