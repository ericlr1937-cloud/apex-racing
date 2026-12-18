import * as T from 'three'
import { mirror } from './crosscut-rig'

// The caliper belongs to the upright. Its enamel and fasteners must not
// rotate with the spokes or inherit the wheel's shutter blur.
export function brakeDetail(car: T.Group, cube: T.Texture) {
  const hub = car.getObjectByName('Steer_RR')!
  const wheel = car.getObjectByName('Wheel_RR')!
  const steel = new T.MeshStandardMaterial({color:0xa7a395, metalness:.87, roughness:.29})
  const socket = new T.MeshStandardMaterial({color:0x10131b, metalness:.68, roughness:.42})
  mirror(steel,cube)
  const washer = new T.CylinderGeometry(.007,.007,.002,28).rotateZ(-Math.PI/2)
  const screw = new T.CylinderGeometry(.0046,.0046,.003,8).rotateZ(-Math.PI/2)
  const pit = new T.CircleGeometry(.0024,6).rotateY(Math.PI/2)
  for (const [x,y,z] of [[.081,-.09,.161],[.087,.084,.161]]) {
    for (const [g,m,d] of [[washer,socket,0],[screw,steel,.0013],[pit,socket,.00286]] as const) {
      const part = new T.Mesh(g,m)
      part.position.set(x+d,y,z)
      hub.add(part)
    }
  }
  const ring = new T.Mesh(new T.TorusGeometry(.0308,.00105,10,72).rotateY(Math.PI/2),steel)
  ring.position.x=.093
  wheel.add(ring)
  const badge = document.createElement('canvas')
  badge.width=1024
  badge.height=256
  const g=badge.getContext('2d')!
  g.setTransform(1,0,-.22,1,30,0)
  g.fillStyle='white'
  g.font='italic 900 217px Arial, sans-serif'
  g.fillText('APEX',250,207)
  for(let i=0;i<3;i++)g.fillRect(62+i*59,52,36,155)
  const map = new T.CanvasTexture(badge)
  map.anisotropy=8
  for (const assembly of [wheel,hub]) for (const part of assembly.children) {
    if (!(part instanceof T.Mesh)) continue
    const m = part.material as T.MeshStandardMaterial
    const enamel=m.name.startsWith('amdb11_caliper')
    if (!enamel && !m.name.startsWith('amdb11_brake')) continue
    const prev=m.onBeforeCompile
    m.customProgramCacheKey=()=>enamel?'upright-enamel':'rotor-tooling'
    m.onBeforeCompile=function(s,renderer) {
      prev.call(this,s,renderer)
      s.vertexShader='varying vec3 hubSpace;\n'+s.vertexShader.replace(
        '#include <begin_vertex>', '#include <begin_vertex>\nhubSpace=position;')
      s.uniforms.transfer={value:map}
      s.fragmentShader='varying vec3 hubSpace; uniform sampler2D transfer;\n'+s.fragmentShader.replace(
        '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n'+(enamel?`
          vec2 uv = vec2(hubSpace.y/.122+.5, (hubSpace.z-.169)/.0305+.5);
          float mark = texture2D(transfer,uv).a * smoothstep(.077,.081,hubSpace.x);
          float grit = fract(52.982*fract(dot(floor(hubSpace.yz*1620.),vec2(.06711,.00583))));
          diffuseColor.rgb = mix(diffuseColor.rgb*(.83+.17*grit),vec3(.78,.76,.69),mark);
          roughnessFactor += .083*grit;
        `:`
          vec2 p=hubSpace.yz;
          float r=length(p);
          float k=atan(p.y,p.x);
          float annulus=smoothstep(.116,.122,r)*(1.-smoothstep(.189,.196,r));
          float scrape=(.44*sin(r*1810.)+.3*cos(r*4487.)+.26*sin(r*8762.))
            *(1.-smoothstep(.0004,.0015,fwidth(r)));
          float band=floor((r-.12)/.021);
          float dist=length(vec2(fract(k*3.819719+band*.203)-.5,fract((r-.12)/.021)-.5)*vec2(r*.262,.021));
          float bore=1.-smoothstep(.002,.0036,dist);
          diffuseColor.rgb*=mix(.36,(.96+.18*scrape)*(1.-.88*bore),annulus);
          roughnessFactor+=.066*scrape+.39*bore;
        `))
    }
  }
}

// The projector and its ring share the optical axis of the two circular
// emitter meshes in the 458 export. Radii below are in metres.
export function lampOptics(car: T.Group, cube: T.Texture) {
  const chassis = car.getObjectByName('Chassis')!
  const projector = chassis.getObjectByName('lights') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  const led = chassis.getObjectByName('leds') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  projector.material.emissiveIntensity = .16
  led.material.emissiveIntensity = 2.4
  const shell = new T.MeshStandardMaterial({ color: 0x181c22, metalness: .69, roughness: .23 })
  const chrome = new T.MeshStandardMaterial({ color: 0xbac4c9, metalness: .93, roughness: .145 })
  const lens = new T.MeshPhysicalMaterial({ color: 0x8aa7c5, clearcoat: 1, clearcoatRoughness: .032,
    metalness: .78, roughness: .09, transparent: true, opacity: .37, depthWrite: false })
  const iris = new T.MeshStandardMaterial({ color: 0x183044, metalness: .65, roughness: .18,
    emissive: 0x4f779d, emissiveIntensity: .33 })
  for (const m of [shell, chrome, iris, lens]) mirror(m,cube)
  const ring = (r: number, w: number) => new T.TorusGeometry(r,w,10,80)
  const bulb = new T.MeshBasicMaterial({ color: new T.Color(4.4,5.4,6.5) })
  const elements: [T.BufferGeometry,T.Material,number][] = [
    [ring(.031,.0045),shell,0], [ring(.033,.0011),chrome,.0034],
    [ring(.025,.0029),chrome,.001], [ring(.021,.0018),shell,.0034],
    [new T.SphereGeometry(.021,40,18).scale(1,1,.39),iris,.001],
    [ring(.014,.00075),chrome,.0075],
    [new T.SphereGeometry(.0095,32,16).scale(1,.89,.43),bulb,.0073],
    [new T.SphereGeometry(.028,56,24).scale(1,1,.48),lens,.002],
  ]
  for (const x of [.67455,-.6791]) {
    for (const [geo,mat,z] of elements) {
      const part = new T.Mesh(geo,mat)
      part.position.set(x,.6087,-1.856-z)
      part.renderOrder = 1
      chassis.add(part)
    }
  }
}

// The source wheel is circular. Compress only the rubber below the loaded
// axle, keeping the rim concentric. Wheel rotation lives in modelMatrix.
export function loadedTyre(m: T.MeshStandardMaterial) {
  m.customProgramCacheKey = () => 'rain-contact'
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 up = vec3(modelMatrix[0].y,modelMatrix[1].y,modelMatrix[2].y);
      float h = dot(up,position);
      float footprint = 1.-smoothstep(-.34,-.278,h);
      transformed += up*max(0.,-.341-h);
      transformed.x += .0058*footprint*smoothstep(.054,.12,abs(position.x))*sign(position.x);
    `)
  }
}

// Droplets leave the two trailing edges at the measured wheel positions.
// Their initial velocity relative to the car follows ground speed. Gravity
// returns the larger drops to the road. Sample in absolute time for seeks.
export function wheelSpray(car: T.Group) {
  const geo = new T.BufferGeometry()
  const n = 3100
  const seeds = new Float32Array(n*3)
  let seed = 45
  for (let i=0; i<seeds.length; i++) seeds[i] = (seed = 16807*seed%2147483647)/2147483647
  geo.setAttribute('position',new T.BufferAttribute(seeds,3))
  const time = {value:0}
  const material = new T.ShaderMaterial({
    uniforms: {time}, transparent:true, depthWrite:false,
    vertexShader:`
      uniform float time;
      varying float opacity;
      void main() {
        float side = mod(float(gl_VertexID),2.)*2.-1.;
        float u = fract(position.x+time*4.);
        float age = u*.25;
        float speed = 11.75+.32*(time-age);
        float lift = .34+position.z*2.3;
        float h = .005+age*(lift-4.905*age);
        vec3 p = vec3(side*(.628+.237*position.y+age*(position.y-.31)*3.),h,
          1.34+age*(speed+position.z*3.4));
        vec4 v = modelViewMatrix*vec4(p,1.);
        opacity = .47*smoothstep(.002,.024,h)*(1.-u)*(1.-u)*smoothstep(.08,.45,-v.z);
        gl_Position = projectionMatrix*v;
        gl_PointSize = clamp(.0011*projectionMatrix[1][1]*540./max(.2,-v.z),1.,5.);
      }`,
    fragmentShader:`varying float opacity; void main(){
      gl_FragColor=vec4(.73,.85,.97,opacity*(1.-smoothstep(.07,.5,length(gl_PointCoord-.5))));
    }`
  })
  const spray = new T.Points(geo,material)
  spray.frustumCulled = false
  car.add(spray)
  return (t:number) => {time.value = t}
}
