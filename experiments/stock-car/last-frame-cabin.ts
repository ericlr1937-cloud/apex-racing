import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

// Millimetres from the centre of the M4 wheel. The moving parts are sampled
// from the film clock, including during shutter integration and reverse seeks.
export function cabin(car: T.Group) {
  const rig = new T.Group()
  rig.name = 'Last Frame · cockpit'
  rig.position.set(-.355,.86,-.33)
  rig.scale.setScalar(.001)
  rig.visible = false
  car.add(rig)
  const part = (parent:T.Object3D, geom:T.BufferGeometry, m:T.Material, x=0,y=0,z=0) => {
    const mesh = new T.Mesh(geom,m)
    mesh.position.set(x,y,z)
    parent.add(mesh)
    return mesh
  }
  const box = (w:number,h:number,d:number,r:number) => new RoundedBoxGeometry(w,h,d,3,r)
  const dark = new T.MeshStandardMaterial({color:0x10141a,roughness:.48,metalness:.25})
  const edge = new T.MeshStandardMaterial({color:0x8f99a5,roughness:.29,metalness:.72})
  const alloy = new T.MeshStandardMaterial({color:0x444c59,roughness:.35,metalness:.6})
  const enamel = new T.MeshStandardMaterial({color:0xe3e9ea,roughness:.22,metalness:.26,emissive:0xbfcaca,emissiveIntensity:.52})
  let seed = 92
  const grain = () => (seed = Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  function surface(size:number, pattern:(x:number,y:number)=>number) {
    const pixels = new Uint8Array(size*size*4)
    for(let i=0;i<size*size;i++) {
      const c = T.MathUtils.clamp(pattern(i%size,Math.floor(i/size)),0,255)
      pixels.set([c,c,c,255],i*4)
    }
    const tex = new T.DataTexture(pixels,size,size)
    tex.wrapS=tex.wrapT=T.RepeatWrapping
    tex.magFilter=T.LinearFilter
    tex.minFilter=T.LinearMipmapLinearFilter
    tex.generateMipmaps=true
    tex.anisotropy=8
    tex.needsUpdate = true
    return tex
  }
  const carbon = surface(256,(x,y)=>{
    const a=(x+y+256)%128,b=(x-y+256)%128
    const h=(Math.floor(a/16)+Math.floor(b/16))%4<2?a:b
    return 95+78*Math.sin((h%16)*Math.PI/16)+48*Math.sin(h*Math.PI/2)+grain()*22
  })
  carbon.repeat.set(2,8)
  const composite = new T.MeshPhysicalMaterial({color:0x66717b,map:carbon,bumpMap:carbon,bumpScale:.00005,
    metalness:.19,roughness:.37,clearcoat:.72,clearcoatRoughness:.18})

  // The donor wheel has no UVs on leather or trim. Use chassis-space grain,
  // swapping the original materials back before the exterior cameras see it.
  const finishes: [T.Mesh,T.Material,T.Material][] = []
  const rim = new T.MeshPhysicalMaterial({color:0x252627,roughness:.81,sheen:.44,
    sheenColor:0xa6a7a9,sheenRoughness:.77})
  rim.onBeforeCompile = shader=>{
    shader.vertexShader='varying vec3 leatherP;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n leatherP=position;')
    shader.fragmentShader='varying vec3 leatherP;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 local=leatherP-vec3(-.355,.86,-.33);
      vec2 uvL=vec2(atan(local.y,local.x)*.16,atan(local.z+local.y*.29,length(local.xy)-.157)*.019);
      vec2 tile=uvL/.0036;
      tile.x+=.5*mod(floor(tile.y),2.);
      float d=length(fract(tile)-.5);
      float grainL=fract(52.982*fract(dot(floor(leatherP*4200.),vec3(.06711,.00583,.04184))));
      float pore=(1.-smoothstep(.095,.21,d))*(1.-smoothstep(.11,.44,max(fwidth(tile.x),fwidth(tile.y))));
      diffuseColor.rgb*=(.72+.56*grainL)*(1.-.86*pore);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      normal = normalize(normal+vec3(.10*(grainL-.5),.067*grainL-.03,0.)-vec3((fract(tile)-.5)*pore*1.25,0.));
    `)
  }
  const accent = new T.MeshStandardMaterial({color:0x314963,roughness:.65})
  const consoleTrim = new T.MeshStandardMaterial({color:0x1d2026,metalness:.15,roughness:.47})
  car.traverse(o=>{
    if(!(o instanceof T.Mesh) || !/^M4xNME_steer_stitch_/.test(o.name))return
    if(o.name.endsWith('Leather_0')) finishes.push([o,o.material,rim])
    if(o.name.endsWith('stitch_0')) finishes.push([o,o.material,accent])
    if(/_(Black|Carbon1)_0$/.test(o.name)) finishes.push([o,o.material,consoleTrim])
  })

  // A hooded auxiliary race display in the steering wheel aperture.
  const cluster = new T.Group()
  cluster.position.set(0,48,-116)
  cluster.rotation.x = -.22
  rig.add(cluster)
  part(cluster,box(231,90,23,6),dark,0,0,-10)
  part(cluster,box(228,87,6,3),edge,0,0,-1)
  part(cluster,box(226,85,6,2.5),alloy)
  part(cluster,box(219,78,4,2),dark,0,0,1.2)
  const screw = new T.CylinderGeometry(2.65,2.95,1.3,32).rotateX(Math.PI/2)
  for (const x of [-108,108]) for(const y of [-37,37]) {
    part(cluster,screw,edge,x,y,3.5)
    part(cluster,new T.CircleGeometry(1.6,6),dark,x,y,4.2)
  }
  const canvas = document.createElement('canvas')
  canvas.width = 1200
  canvas.height = 400
  const g = canvas.getContext('2d')!
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  part(cluster,new T.PlaneGeometry(208,69.33),new T.MeshBasicMaterial({map:texture,toneMapped:false}),0,0,3.35)
  // Soft window reflection in the outer polycarbonate, separated from the LCD.
  const coating = document.createElement('canvas')
  coating.width=1200
  coating.height=400
  const c=coating.getContext('2d')!
  const glint=c.createLinearGradient(740,520,1060,-20)
  for(const [v,color] of [[0,'#52719119'],[.35,'#4967910c'],[.66,'#5d7d9723'],
    [.67,'#88b8e63d'],[.82,'#94aec434'],[.94,'#ecc99a1c'],[1,'#e5d4bd11']] as const) glint.addColorStop(v,color)
  c.fillStyle=glint
  c.fillRect(0,0,1200,400)
  for(let i=0;i<1400;i++) {
    c.fillStyle='rgba(210,220,224,'+grain()*.23+')'
    c.fillRect(grain()*1200,grain()*400,.4+grain(),.4+grain())
  }
  const reflection = new T.CanvasTexture(coating)
  reflection.colorSpace=T.SRGBColorSpace
  const glass = new T.MeshPhysicalMaterial({map:reflection,metalness:.04,roughness:.1,transparent:true,
    emissive:0x859cbe,emissiveIntensity:.5,clearcoat:1,depthWrite:false})
  part(cluster,box(212,73,1.9,.92),glass,0,0,4.4)
  for(const y of [-36,36]) part(cluster,box(210,1.1,1.4,.5),edge,0,y,5.3)
  const bulbs = Array.from({length:15},(_,i)=>{
    const x=12*i-84
    part(cluster,new T.CylinderGeometry(3.4,3.6,1.3,20).rotateX(Math.PI/2),dark,x,39.6,3.6)
    const lamp = new T.MeshPhysicalMaterial({color:0x1b2128,emissive:i<7?0x00c799:i<11?0xff920f:0xff2400,
      roughness:.21,clearcoat:1})
    part(cluster,new T.SphereGeometry(2.7,20,12),lamp,x,39.6,4).scale.z=.46
    return lamp
  })
  const spill = new T.PointLight(0xff5523,.002,.14)
  spill.position.set(70,43,26)
  cluster.add(spill)
  const type = (value:string,x:number,y:number,size:number,color='#edf4ff') => {
    g.fillStyle = color
    g.font = 'italic 700 '+size+'px Arial, sans-serif'
    g.textAlign = 'center'
    g.fillText(value,x,y)
  }
  let last = ''
  function dashboard(speed:number,rpm:number,gear:number) {
    const rev = Math.round(rpm/10)*10
    const v = Math.round(speed)
    const key = [v,rev,gear].join('/')
    if (last===key) return
    last = key
    const warn = rev>=7000
    spill.color.setHex(warn?0xff4016:0xaccff8)
    spill.intensity=warn?.005:.0011
    bulbs.forEach((m,i)=>m.emissiveIntensity=rev>4150+206*i ? 1.95 : .018)
    g.fillStyle = '#131b22'
    g.fillRect(0,0,1200,400)
    g.save()
    g.transform(1,0,-.27,1,35,0)
    for (let n=0;n<40;n++) {
      const color = n<28?'#63e8fa':n<35?'#ffb53a':'#ff4028'
      g.fillStyle = rev >= (n+1)*200 ? color : '#272e36'
      g.fillRect(n*29,15,25,48)
      if (n%5===0) type(String(n/5),n*29+6,101,34,'#a1b3c7')
    }
    g.restore()
    g.fillStyle = warn?'#c52d13':'#35464e'
    g.fillRect(490,124,202,233)
    type(String(gear),588,311,228)
    type(String(v),233,295,171)
    type('km/h',233,362,52,'#a8bbc9')
    type(String(rev),952,283,137,warn?'#ff603b':'#ffffff')
    type('RPM',952,351,52,'#a8bbc9')
    g.fillStyle = '#08131c35'
    for(let i=0;i<400;i+=3)g.fillRect(0,i,1200,1)
    g.fillStyle = '#08131c29'
    for(let i=0;i<1200;i+=3)g.fillRect(i,0,1,400)
    texture.needsUpdate = true
  }

  // Knitted fabric grain with a second, slightly raised thread along the seams.
  const map = surface(256,(x,y)=>150+grain()*78+56*Math.cos(Math.PI/4*(x+Math.abs(y%8-4))))
  map.repeat.set(3.7,1.7)
  const cloth = new T.MeshPhysicalMaterial({color:0x414953,roughness:.87,map,bumpMap:map,bumpScale:.00016,
    sheen:.53,sheenColor:0x99b2d2,sheenRoughness:.73})
  const blue = cloth.clone()
  blue.color.setHex(0x2869a2)
  const thread = new T.MeshStandardMaterial({color:0xb5cbe0,roughness:.85})
  const grip = cloth.clone()
  // Print the traction ribs into the finger surface along the tube UVs.
  // A separate rigid strip would float off the cloth around the knuckle.
  grip.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float along=vMapUv.x/3.7;
      float band=abs(fract(along*26.)-.5);
      float rib=(1.-smoothstep(.15,.23,band))*smoothstep(.53,.58,along)*(1.-smoothstep(.86,.88,along));
      diffuseColor.rgb*=1.-.73*rib;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor -= .36*rib;
    `)
  }
  const stitch = cloth.clone()
  stitch.color.setHex(0xcdd3d5)
  const sph = new T.SphereGeometry(1,32,20)
  const pad = (p:T.Object3D,m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number) => {
    const a=part(p,sph,m,x,y,z)
    a.scale.set(w,h,d)
    return a
  }
  function cord(p:T.Object3D,m:T.Material,r:number,pts:number[][]) {
    const line = new T.CatmullRomCurve3(pts.map(a=>new T.Vector3(...a)))
    part(p,new T.TubeGeometry(line,32,r,16,false),m)
    for(const k of [0,pts.length-1]) {
      const [x,y,z] = pts[k]
      pad(p,m,x,y,z,r,r,r)
    }
  }
  const blade = new T.Group()
  const finger = new T.Group()
  for(const s of [-1,1]) {
    const side = new T.Group()
    side.scale.x = s
    rig.add(side)
    const paddle = s===1 ? blade : new T.Group()
    paddle.position.set(43,12,-64)
    side.add(paddle)
    part(paddle,box(62,24,10,3),dark,24,0,0)
    part(paddle,box(24,93,6,2.8),edge,52,33,0).rotation.z=.13
    part(paddle,box(21,90,3,1.45),composite,52,33,2).rotation.z=.13
    part(paddle,box(13,2.2,.8,.38),enamel,48,59,3.65)
    if(s===1) part(paddle,box(2.2,13,.8,.38),enamel,48,59,3.65)
    for(const y of [0,14,28]) {
      const x = 52+(33-y)*.13
      part(paddle,new T.TorusGeometry(3.6,.62,10,32),edge,x,y,3.75)
      part(paddle,new T.CircleGeometry(3.7,28),dark,x,y,3.6)
      part(paddle,new T.CircleGeometry(2.3,6),alloy,x,y,3.68)
    }

    // The palm and thumb wrap the near face. Three curled fingers remain
    // anchored behind the rim while the index draws the lever towards us.
    pad(side,cloth,178,-19,49,38,43,84).rotation.x=.54
    pad(side,blue,179,1,9,35,53,33).rotation.z=-.17
    pad(side,cloth,168,1,20,29,48,26)
    for(let i=0;i<3;i++) {
      const y = -13+i*8
      cord(side,i===2?stitch:blue,2.1,[[158,y+8,48],[171,y,53],[185,y-5,49],[197,y-6,43]])
    }
    cord(side,blue,2.2,[[150,-10,39],[152,7,40],[159,29,40],[172,43,32],[180,45,25]])
    cord(side,thread,.68,[[147,-10,39],[150,7,40],[158,29,40],[170,43,32],[179,46,25]])
    cord(side,grip,14,[[169,-21,32],[142,-1,27],[124,18,20],[123,30,4]])
    cord(side,blue,7,[[161,-5,41],[143,9,35],[128,24,26],[123,38,11]])
    cord(side,thread,.75,[[161,-10,45],[142,4,40],[124,21,32],[118,34,19],[118,41,8]])
    for(let i=0;i<3;i++) {
      const y = 13-i*22
      cord(side,cloth,11-i*.65,[[194,y,0],[185,y,-18],[164,y,-29],[144,y,-26],[138,y,-12]])
    }
    const index = s===1 ? finger : new T.Group()
    index.position.set(182,35,-9)
    side.add(index)
    cord(index,grip,12.4,[[6,0,12],[0,0,-12],[-22,11,-43],[-49,15,-65],[-82,13,-69]])
    cord(index,blue,8.6,[[6,6,10],[-1,8,-13],[-24,17,-44],[-49,21,-66],[-80,19,-69]])
    cord(index,thread,.75,[[4,10,5],[-7,12,-13],[-30,20,-40],[-55,23,-58],[-80,22,-62]])
    cord(side,thread,.87,[[167,24,36],[183,21,41],[199,17,35],[210,14,18]])
  }

  const point = new T.Vector3()
  const smooth = T.MathUtils.smoothstep
  return (t:number,camera:T.PerspectiveCamera,speed:number,rpm:number,gear:number,kick:number) => {
    const visible = t>=4.5 && t<7.5
    if(rig.visible!==visible) for(const [mesh,prev,next] of finishes) mesh.material = visible?next:prev
    rig.visible = visible
    if(!rig.visible) return 0
    dashboard(speed,rpm,gear)
    const reach = smooth(t,6.30,6.58)-smooth(t,7,7.34)
    const pull = smooth(t,6.59,6.75)-smooth(t,6.82,7.04)
    blade.rotation.y = -.175*pull
    blade.rotation.x = .235*pull
    finger.rotation.y = -.42*(1-reach)+.194*pull
    finger.rotation.x = -.17*(1-reach)-.115*pull
    finger.rotation.z = .09*(1-reach)
    const macro = t>=6.25
    const shift = smooth(t,6.25,7.5)
    reflection.offset.x=macro?.042*(shift-.5):-.18
    if(macro) {
      // Sightline above the M4's leather hub, below the upper rim.
      camera.position.set(-.443+.024*shift,1.043+.002*kick,-.145-.014*shift+.003*kick)
      point.set(-.271-.012*shift,.919+.001*kick,-.402)
      camera.fov = 24.2
    } else {
      const approach = smooth(t,4.5,6.25)
      camera.position.set(-.355-.008*approach,1.098+.001*Math.sin(22*t),.044-.013*approach)
      point.set(-.455-.038*approach,.889,-.956)
      camera.fov = 53
    }
    car.localToWorld(camera.position)
    camera.lookAt(car.localToWorld(point))
    camera.updateProjectionMatrix()
    if(!macro) return 11
    // Pull focus to the falling revs a few frames after the mechanical click.
    const rack = smooth(t,6.82,7.27)
    return camera.position.distanceTo(car.localToWorld(point.set(-.255-.055*rack,.925,-.391+.012*pull-.054*rack)))
  }
}
