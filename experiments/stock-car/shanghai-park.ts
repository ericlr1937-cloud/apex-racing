import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { stamp } from './track'

// bake-park.py provides two side views, a verge and an overhead crown. The
// broadleaf and island trunks land at different points in their source cells.
export function gardens(image: HTMLImageElement) {
  const atlas = stamp(1024, 1024, g => g.drawImage(image, 0, 0, 1024, 1024))
  atlas.anisotropy = 1
  const material = new T.MeshBasicMaterial({
    map: atlas, alphaTest: .31, side: T.DoubleSide, vertexColors: true,
  })
  function card(cell: number, cap = false, mirror = false) {
    const geo = new T.PlaneGeometry(1,1,cap ? 2 : 1,2)
    const { uv, position } = geo.attributes
    const colours = new T.BufferAttribute(new Float32Array(position.count*3),3)
    geo.setAttribute('color',colours)
    for (let i=0;i<uv.count;i++) {
      const u = uv.getX(i), v = uv.getY(i)
      const base = [.037,.069,.03,.005][cell]
      uv.setXY(i, ((cell&1)+.005+.99*u)/2, (1-(cell>>1)+base+(.994-base)*v)/2)
      const x = (u-[.454,.49,.5,.5][cell])*(mirror ? -1 : 1)
      const l = cap ? .94 : .38+.73*v
      colours.setXYZ(i,1.13*l, l, .94*l)
      if (cap) {
        // A shallow dome keeps an oblique camera from exposing the X-shaped
        // intersection of the side planes and preserves gaps in the canopy.
        position.setXYZ(i,.98*x,.417-.42*(x*x+(v-.5)**2),.98*(.5-v))
      } else position.setXYZ(i,x,v-.5,(.5-Math.abs(v-.5))*.104)
    }
    return geo
  }
  const trees = [0,1,2].map(shape => {
    const a = card(shape === 2 ? 1 : 0,false,shape === 1)
    const b = card(shape === 0 ? 0 : 1,false,shape !== 1).rotateY(Math.PI/2)
    return mergeGeometries([a,b,card(3,true)])
  })
  return { material, trees, hedge: card(2) }
}
