import * as T from 'three'
import {road,yaw as direction} from './line'
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

const names = ['ethan_casual', 'emma_casual', 'andre_casual', 'mia_smart', 'ryan_smart']
const V = T.Vector3
const Q = T.Quaternion
const up = new V(0, 1, 0)
const { sin, atan, PI, sqrt } = Math
const { smoothstep, clamp } = T.MathUtils
const position = (o:T.Object3D) => o.getWorldPosition(new V())
const rotation = (o:T.Object3D) => o.getWorldQuaternion(new Q())

function setRotation(o:T.Object3D, q:T.Quaternion) {
  o.quaternion.copy(rotation(o.parent!).invert().multiply(q))
}

function handset() {
  const phone = new T.Group()
  phone.name = 'Recording'
  const alloy = new T.MeshStandardMaterial({color:0x343a40, metalness:.66, roughness:.34})
  const glass = new T.MeshStandardMaterial({color:0x16242c, metalness:.34, roughness:.17, emissive:0x0a1014})
  phone.add(new T.Mesh(new RoundedBoxGeometry(.161,.079,.011,3,.005), alloy))
  const screen = new T.Mesh(new RoundedBoxGeometry(.154,.072,.002,3,.001), glass)
  screen.position.z = -.0055
  phone.add(screen)
  for (const [x,y] of [[-.065,.028],[-.047,.028]]) {
    const camera = new T.Mesh(new T.CylinderGeometry(.007,.008,.006,18),glass)
    camera.rotation.x = PI / 2
    camera.position.set(x,y,.006)
    phone.add(camera)
  }
  const dot = new T.Mesh(new T.CircleGeometry(.004,14),new T.MeshBasicMaterial({color:0xff4023,side:T.DoubleSide}))
  dot.position.set(.055,.022,-.0066)
  phone.add(dot)
  phone.traverse(o=>{o.castShadow = true})
  return phone
}

// The Rocketbox arms run along local X. Solve both hands against the same phone
// in world coordinates so the screen stays steady as the shoulders turn.
function grip(actor:T.Object3D, side:number) {
  const arm = (suffix:string) => actor.getObjectByName('mixamorig'+(side>0?'Left':'Right')+suffix)!
  const upper = arm('Arm'), lower = arm('ForeArm'), hand = arm('Hand')
  const a = lower.position.length(), b = hand.position.length()
  const fingers = ['Index','Middle','Ring','Pinky','Thumb'].flatMap((digit,i)=>
    [1,2,3].map(j=>{
      const joint = arm('Hand'+digit+j)
      const bend = i===4 ? [.57,.15,.24] : [.58 + i*.035,.46,.25]
      return {joint, pose:joint.quaternion.clone().multiply(new Q().setFromAxisAngle(new V(0,0,1),bend[j-1]))}
    }))
  function align(joint:T.Object3D, axis:T.Vector3, normal:T.Vector3) {
    const y = new V().crossVectors(normal,axis).normalize()
    const z = new V().crossVectors(axis,y)
    setRotation(joint,new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(axis,y,z)))
  }
  return (phone:T.Object3D)=>{
    const origin = position(upper)
    const wrist = phone.localToWorld(new V(side*.102,-.073,-.055))
    const reach = wrist.clone().sub(origin)
    const d = Math.min(reach.length(),a+b-.0001)
    const n = reach.normalize()
    const along = (a*a - b*b + d*d) / (2*d)
    const pole = new V(side*.52,-1,-.29).applyQuaternion(rotation(phone))
    pole.addScaledVector(n,-pole.dot(n)).normalize()
    const humerus = n.clone().multiplyScalar(along).addScaledVector(pole,sqrt(Math.max(0,a*a-along*along)))
    const radius = n.clone().multiplyScalar(d).sub(humerus).normalize()
    const normal = new V().crossVectors(radius,humerus).normalize()
    align(upper,humerus.normalize(),normal)
    align(lower,radius,normal)
    const axis = new V(-.16*side,.59,.79).normalize().applyQuaternion(rotation(phone))
    align(hand,axis,new V(0,-side,0).applyQuaternion(rotation(phone)))
    for(const f of fingers) f.joint.quaternion.copy(f.pose)
  }
}

const shirts = [0xe68243,0x9fb1ce,0xe5dac9,0x445869,0xb93433,0x526960,0x312f35]
function dress(actor:T.Object3D, tee:boolean, choice:number) {
  const hide = tee ? ['Outfit_original','Skin_original'] : ['Top_tee','Trousers','Skin_tee']
  for (const name of hide) actor.getObjectByName(name)?.removeFromParent()
  actor.traverse(o=>{
    if (!(o instanceof T.SkinnedMesh)) return
    o.castShadow = true
    o.receiveShadow = true
    // The grip and clapping hands move far outside their bind-pose bounds.
    o.boundingSphere = new T.Sphere(new V(0,1.15,0),1.4)
    if (o.name==='Hair') {
      o.material.alphaTest = .39
      o.material.transparent = false
      o.material.depthWrite = true
    }
    if (o.name==='Top_tee' || o.name==='Trousers' || o.name==='Outfit_original') {
      const m:T.MeshStandardMaterial = o.material.clone()
      if (o.name==='Top_tee') m.color.setHex(shirts[choice%shirts.length])
      else if (o.name==='Trousers') m.color.setHex(choice%2 ? 0x404959 : 0x413f39)
      else m.color.setHex([0xebe6d8,0xacc0cc,0xebc7ac,0xa7a39f][choice%4])
      o.material = m
    }
  })
}

// Sample absolute times, including backwards shutter samples. Keeping the hips
// and legs in the fitted bind pose anchors both soles during the pan.
function motion(actor:T.Object3D, clip:T.AnimationClip) {
  const channels = clip.tracks.flatMap(track=>{
    const [name,key] = track.name.split('.')
    if (key!=='quaternion' || !/^mixamorig(Spine[12]|Head|Neck|(?:Left|Right)(?:Shoulder|Arm|ForeArm|Hand))/.test(name)) return []
    return [{bone:actor.getObjectByName(name)!,curve:track.createInterpolant()}]
  })
  return (time:number)=>{
    const frame = clamp(time,0,clip.duration-.001)
    for (const {bone,curve} of channels) bone.quaternion.fromArray(curve.evaluate(frame))
  }
}

export async function people(scene:T.Scene, loader:GLTFLoader):Promise<(t:number,s:number)=>void> {
  const cast = await Promise.all(names.map(n=>loader.loadAsync('/assets/velocity/people/'+n+'.glb')))
  const steps:Array<(t:number,s:number)=>void> = []
  function add(id:number, x:number, station:number, variant:number, hero=false) {
    const source = cast[id]
    const actor = clone(source.scene)
    const side = Math.sign(x)
    const phase = variant*2.339
    const female = id===1 || id===3
    const scale = hero ? 1 : .989 + .043*sin(phase)
    actor.name = hero ? 'Trackside camera' : 'Spectator '+variant
    dress(actor,!hero && (variant%4===1 || variant%7===2 || id===2),hero?0:variant)
    actor.position.copy(road(station,x))
    actor.rotation.y = direction(station)-side*PI/2 + (hero ? 0 : .29*sin(phase*.66))
    actor.scale.setScalar(scale)
    actor.updateMatrixWorld(true)
    actor.position.y = -new T.Box3().setFromObject(actor.getObjectByName('Shoes')!, true).min.y - .0005 + (station>520&&station<974 ? -.15:0)
    scene.add(actor)
    const action = hero ? 'Idle' : ['Idle','Wave','Clap','Idle','Cheer','Clap','Idle'][variant%7]
    const sample = motion(actor,source.animations.find(c=>c.name===action)!)
    // Rocketbox parents both legs to Spine. Twist only above that joint.
    const torso = ['Spine1','Spine2','Neck','Head'].map(n=>actor.getObjectByName('mixamorig'+n)!)
    const phone = hero ? handset() : undefined
    if (phone) scene.add(phone)
    const hands = hero ? [grip(actor,1),grip(actor,-1)] : []
    steps.push((t,s)=>{
      const delta = s-station
      actor.visible=Math.abs(delta)<96
      if(phone)phone.visible=actor.visible
      if(!actor.visible)return
      const timing = delta/50+.16*sin(phase)
      let frame = timing*(.95+.12*sin(phase*.73))
      if (action==='Idle') frame = 4.7+2.8*sin(phase)+1.7*sin(t*.53+phase)
      if (action==='Clap') frame += 1.16+.61*sin(phase)
      if (action==='Cheer') frame += 4.47+1.04*sin(phase)
      if (action==='Wave') frame += female?1.65:1.04
      sample(frame)
      const yaw = hero ? -atan((delta+.95)/10.6)
        : -side*.78*atan((delta-3.5-3*sin(phase))/(11+4*sin(.3*phase)))
      const weights = hero ? [.39,.41,.12,.08] : [.21,.23,.21,.35]
      for (let i=0;i<torso.length;i++) {
        const joint = torso[i]
        const localUp = up.clone().applyQuaternion(rotation(joint.parent!).invert())
        joint.quaternion.premultiply(new Q().setFromAxisAngle(localUp,yaw*weights[i]))
      }
      if (phone) {
        const lift = smoothstep(delta,-36,-9) * (1-smoothstep(delta,37,67))
        const turn = new Q().setFromAxisAngle(up,-PI/2+yaw)
        const pitch = new Q().setFromAxisAngle(new V(1,0,0).applyQuaternion(turn),.086+.54*(1-lift))
        setRotation(torso[3],pitch.multiply(rotation(torso[3])))
        phone.position.copy(position(torso[2])).add(
          new V(-.018,.134-.356*(1-lift),.384+.045*lift).applyQuaternion(turn))
        phone.quaternion.copy(turn)
        phone.rotateX(.09-.58*(1-lift))
        phone.rotateZ(.016*sin(t*2.7)+.09*(1-lift))
        for(const hold of hands) hold(phone)
      }
    })
  }
  add(2,8.45,224,0,true)
  // Stagger race fans along the pavement, leaving a clean lane behind the camera.
  const clusters = [
    [101,-1,3], [105,1,2], [145,1,4], [151,-1,2], [186,-1,4], [183,1,2],
    [215,-1,3], [246,1,3], [250,-1,2], [288,-1,5], [316,1,3], [393,1,4],
    [397,-1,2], [437,-1,3], [484,1,3], [487,-1,2],
    [40,1,4],[52,-1,5],[68,1,3],[74,-1,4],[83,1,2],
    [222,-1,2],[226,-1,4],[232,-1,3],[238,-1,2],
    [581,1,3],[589,1,5],[595,1,4],[656,1,3],[669,1,4],[680,1,5],[694,1,2],[720,1,3],
    [1120,-1,4],[1152,-1,2],[1181,-1,5],[1187,-1,3],[1205,-1,4],[1213,1,3],[1283,1,3],
  ]
  let variant = 0
  for(const [station,side,n] of clusters) {
    for(let i=0;i<n;i++) {
      variant++
      const x = side*(8.24+.26*sin(variant*1.33)+(i===3 ? .71 : 0))
      const z = station+.91*(i-(n-1)/2)+.083*sin(variant*8)
      add((variant*3+station)%names.length,x,z,variant)
    }
  }
  return (t,s)=>{for (const step of steps) step(t,s)}
}
