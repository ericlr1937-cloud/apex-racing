/// <reference path="./three-r184.d.ts" />
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { drive as streetRun } from './velocity/drive'
import { rigBMW } from './club-rig'
import { rigImport } from './import-rig'
import { rainGlass } from './crosswind'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'meshoptimizer/meshopt_decoder.module.js'
import { mountain } from './crosscut-mountain'
import { city } from './crosscut-city'
import { rig } from './crosscut-rig'
import { aperture, relayTake } from './relay'
import { glare } from './sunset'
import { chasingLight, isChasingLight, sequence as reel } from './chasing-light'
import { lastFrame } from './last-frame'
import { passageStreet, windscreen, type PassageSample } from './passage-street'
import { passageRidge } from './passage-ridge'
import { launch } from './passage-launch'
import { lastLight } from './last-light'
import { sprint } from './impulse/sprint'
import { flag } from './impulse/flag'
import { plate } from './impulse/plate'
import { sidewalk } from './impulse/sidewalk'
import { start } from './impulse/start'
import { pass } from './impulse/pass'
import { stills } from './last-frame-camera'

declare global {
  interface Window {
    prepare: Promise<void>
    photograph?:string
    passageTake?:PassageSample[]
    raceTake?:ReturnType<typeof import('./flying-lap-plan').plan>['take']
    expose:(n:number,samples:number)=>string
  }
}

const requested=new URLSearchParams(location.search).get('set')
const pursuit=requested==='rain81'||requested==='sun81'||requested==='dash81'||requested==='pass81'
const speed=requested==='streetRun'
const take=speed?'apex':requested==='blue81'?'rain31':requested==='pass81'?'sprint31':requested==='start81'?'grid':requested==='flag81'?'apex':requested==='river81'?'river':requested==='dash81'?'coast31':requested==='rain81'?'rain31':requested==='sun81'?'coast31':requested==='finder'?'alpine':requested==='rainFinder'?'wake':requested
const fullLap=take==='flyingLap'
const witness=take==='lastFrame'||fullLap||take==='finishRoll'||take==='pickups'
const passage=take==='wake'||take==='causeway'||take==='escarpment'||take==='launch'
const chapter=take==='wake'?'paris':take==='causeway'||take==='launch'?'coast':take==='escarpment'?'mountain':
  take==='river'?'track':witness?'harbour':isChasingLight(take)?reel[take].location:undefined
let imprint:((canvas:HTMLCanvasElement,frame:number)=>HTMLCanvasElement)|undefined
const sunset=take==='summit'||take==='slipstream'||!!chapter
const set=take==='summit'?'ridge':take==='slipstream'?'flyby':take
const highland=set==='mountain'||set==='ridge'||chapter==='mountain'
const relay=set==='straight'||set==='lane'||set==='pit'||set==='arcade'||set==='ridge'||set==='flyby'
const grandPrix=set==='straight'||set==='pit'||set==='flyby'||chapter==='track'
const travel=(t:number)=>highland?17.6*t+.194*t*t:22.6*t+.872*t*t
const {sin}=Math
const renderer=new T.WebGLRenderer({powerPreference:'high-performance'})
renderer.setSize(1920,1080)
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=.99
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
document.body.appendChild(renderer.domElement)
const gl=renderer.getContext()
const ext=gl.getExtension('WEBGL_debug_renderer_info')
if(ext)console.log(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
const scene=new T.Scene() as T.Scene & {
  environmentIntensity:number, environmentRotation:T.Euler,backgroundRotation:T.Euler
}
const camera=new T.PerspectiveCamera(32,16/9,.062,624)

async function models(){
  const basis = new KTX2Loader().setTranscoderPath('/basis/').setWorkerLimit(2).detectSupport(renderer)
  const draco=new DRACOLoader().setDecoderPath('/draco/')
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(basis).setDRACOLoader(draco)
  const spider=passage||witness||take==='coast31'||take==='sprint31'
  const model=pursuit?'formula/MCL39-close.glb':spider?'downloads/ferrari.glb':take==='rain31'?'downloads/car.glb':
    grandPrix?'formula/MCL39-close.glb':highland?'expansion/leszkikrov.glb':'930-web.glb'
  const load=async (url:string,colour=true)=>{
    const map=await new T.TextureLoader().loadAsync('/assets/'+url)
    map.anisotropy=8
    map.colorSpace=colour?T.SRGBColorSpace:T.NoColorSpace
    map.wrapS=map.wrapT=T.RepeatWrapping
    return map
  }
  const [gltf,sky,wall,pavement,normal,leaf,grass,grit] = await Promise.all([
    loader.loadAsync('/assets/'+model),
    new HDRLoader().loadAsync(take==='rain31'||take==='wake'?'/assets/kloofendal_overcast_puresky_1k.hdr':'/assets/qwantani_sunset_puresky_1k.hdr'),
    load('precast_concrete_wall_diff_1k.jpg'),load('asphalt_track_diff_1k.jpg'),
    load('asphalt_track_nor_gl_1k.jpg',false),load('reggreentreetexture.png'),
    load('grass_ground_diff_1k.jpg'),load('aerial_asphalt_01_diff_2k.jpg')
  ])
  const masonry = set==='lane'||set==='arcade'||chapter==='alley'||chapter==='paris' ? await Promise.all(
    ['brick','stone'].map(async name=>{
      const [map,normalMap,arm]=await Promise.all(['Diffuse','nor_gl','arm'].map(async kind=>{
        const tile=await basis.loadAsync('/assets/'+name+'-'+kind+'.ktx2')
        tile.colorSpace=kind==='Diffuse'?T.SRGBColorSpace:T.NoColorSpace
        tile.wrapS=tile.wrapT=T.RepeatWrapping
        tile.anisotropy=8
        return tile
      }))
      return {map,normalMap,roughnessMap:arm,aoMap:arm}
    })
  ) : []
  const rivals=(requested==='pass81'||chapter==='track'&&(take!=='river'||requested==='river81'))?await Promise.all([
    loader.loadAsync('/assets/formula/F26-field.glb').then(file=>file.scene),
    fetch('/assets/formula/F26-distance.bin').then(r=>r.arrayBuffer()).then(buf=>new Uint8Array(buf))
  ]):undefined
  const parked=chapter==='paris'&&!passage?await Promise.all(['i20','brz'].map(async name=>
    (await loader.loadAsync('/assets/fleet/'+name+'.glb')).scene))
    :take==='sprint31'||witness||passage?[(await loader.loadAsync('/assets/downloads/car.glb')).scene]:undefined
  const partner=pursuit?(await loader.loadAsync('/assets/downloads/'+(spider?'ferrari':'car')+'.glb')).scene:gltf.scene
  if(spider)rigImport(partner,'458')
  if(take==='sprint31'||witness||passage)rigBMW(parked![0])
  if(take==='rain31')rigBMW(partner)
  if(requested==='pass81')plate(parked![0])
  if(requested==='blue81'||requested==='rain81')plate(partner)
  if(requested==='blue81')partner.userData.approach=true
  if(!speed)draco.dispose()
  if(!speed)basis.dispose()
  const pmrem=new T.PMREMGenerator(renderer)
  scene.environment=scene.background=pmrem.fromEquirectangular(sky).texture
  pmrem.dispose()
  if(!sunset)sky.dispose()
  return {loader,partner,car:gltf.scene,maps:{wall,pavement,normal,leaf,grass,grit},masonry,sky:sunset?sky:undefined,rivals,parked}
}

function lighting(){
  // Same Qwantani afternoon as the Shanghai pit straight.
  scene.backgroundRotation.set(highland?.092:-.012,highland?2.41:2.22,0)
  scene.environmentRotation.copy(scene.backgroundRotation)
  scene.environmentIntensity=.268
  scene.backgroundIntensity=.218
  scene.fog=new T.FogExp2(highland?0xe3b992:0xffbc88,highland?.00372:.00515)
  const sun=new T.DirectionalLight(0xffac61,4.39)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  const span=highland?19:14
  Object.assign(sun.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.31,far:164})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias=-.000067
  sun.shadow.normalBias=.019
  sun.shadow.radius=2.2
  const bounce=new T.DirectionalLight(0xffdeb8,.53)
  bounce.position.set(4,3,3)
  scene.add(sun,sun.target,bounce,new T.HemisphereLight(0xdde6ff,0xab8175,.61))
  return sun
}

function lens(car:T.Group,t:number,yaw:number,pitch:number,turn:number){
  const shot=Math.floor(t*.5), u=t*.5-shot
  const macro=shot===(highland?0:1)
  const close=shot===(highland?1:0)
  const ease=u*u*(3-2*u)
  const v=.58*u+.42*ease
  const fit=(from:number,to:number)=>T.MathUtils.lerp(from,to,v)
  const pos=new T.Vector3()
  const aim=new T.Vector3()
  if(macro){
    const a=highland?1.378:1.25
    const r=highland?.449:.342
    pos.set(fit(highland?2.85:2.44,5.82),fit(r+.04,highland?1.25:.85),fit(-a-.52,.79))
    aim.set(fit(.72,.09),fit(r,highland?.76:.65),fit(-a,-.24))
    camera.fov=fit(34.5,30)
    // Match the hub at the two ends of the McLaren travelling shot. The
    // Porsche pushes in, the rally car pulls back, without reversing time.
    if (highland) {
      aim.z += .238 * (1-v)
      aim.y -= .09 * (1-v)
      camera.fov = fit(30,30.6)
    } else if (u < .5) {
      const w = Math.min(1, u / .367)
      const push = .5-.5*Math.cos(Math.PI*w)
      pos.set(3.43-1.28*push, .68-.12*push, -1.18-.91*push)
      aim.set(.75,.44-.126*push,-.88-.438*push)
      camera.fov=32-1.5*push
    } else {
      const wide = 1-Math.pow(2*u-1,2)
      pos.x += .84*wide
      aim.z += .45*wide
      aim.y += .14*wide
    }
  } else if(close){
    if(highland){
      pos.set(fit(5.17,3.97),fit(2.02,.73),fit(-7.83,-4.97))
      aim.set(.2,fit(1.1,.84),-.49)
      camera.fov=fit(29,28)
    } else {
      pos.set(fit(2.76,4.48),fit(1.49,.42),fit(-9.66,-4.8))
      aim.set(.02,fit(.95,.69),-.44)
      camera.fov=fit(28.1,25.9)
    }
  } else if(highland){
    pos.set(fit(1.95,-1.5),fit(1.54,4.95),fit(5.81,16.45))
    aim.set(fit(.19,1.15),fit(.92,3.19),fit(-.18,-2.1))
    camera.fov=fit(33,36.4)
  } else {
    pos.set(fit(2.19,.83),fit(.62,2.15),fit(5.13,9.12))
    aim.set(0,fit(.82,.91),fit(-.21,-.93))
    camera.fov=fit(29.5,26)
  }
  const vibration=highland?.011:.003
  pos.y+=vibration*(sin(t*31)+.62*sin(t*38))
  const view=new T.Euler(pitch*(macro?.99:.58),yaw,0,'YXZ')
  camera.position.copy(pos.applyEuler(view)).add(car.position)
  camera.lookAt(aim.applyEuler(view).add(car.position))
  camera.rotateZ(turn*-.23)
  camera.updateProjectionMatrix()
}

// Accumulate shutter samples in linear HDR. Bloom, rolloff and grain are applied
// once, at display time. No temporal history is carried across edits.
function film(sun?:T.DirectionalLight){
  const raw=new T.WebGLRenderTarget(1920,1080,{type:T.HalfFloatType,samples:speed?0:4})
  const stock=new T.WebGLRenderTarget(1920,1080,{
    type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
  const plane=new T.PlaneGeometry(2,2)
  const vertexShader='varying vec2 coord; void main(){coord=uv; gl_Position=vec4(position.xy,0.,1.);}'
  const develop = new T.ShaderMaterial({
    vertexShader,depthTest:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
    uniforms:{source:{value:raw.texture},weight:{value:1}},
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D source;
      uniform float weight;
      void main(){
        gl_FragColor=vec4(min(vec3(28.),texture2D(source,coord).rgb)*weight,1.);
      }
    `
  })
  const finish = new T.ShaderMaterial({
    vertexShader,depthTest:false,depthWrite:false,
    uniforms:{source:{value:stock.texture},frame:{value:0},solar:{value:new T.Vector3()},approach:{value:0}},
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D source;
      uniform float frame;
      ${sun?glare:''}
      ${take==='rain31'?(pursuit?rainGlass.replaceAll('218.','168.').replaceAll('286.','228.'):rainGlass):''}
      ${take==='wake'?windscreen:''}
      void main(){
        vec3 exposed=textureLod(source,coord,0.).rgb;
        ${take==='rain31'?'exposed=droplets(exposed,coord);':''}
        ${take==='wake'?'exposed=sprayOnGlass(exposed,coord);':''}
        vec3 halo=vec3(0.);
        for(int i=0;i<12;i++){
          float a=float(i)*2.39996;
          vec2 unit=vec2(cos(a)*.5625,sin(a));
          float r=sqrt((float(i)+.5)/12.);
          halo+=max(vec3(0.),textureLod(source,coord+unit*r*.019,3.).rgb-.69)*.0075;
          halo+=max(vec3(0.),textureLod(source,coord+unit*r*.119,5.).rgb-.59)*.006;
        }
        vec2 p=coord*2.-1.;
        exposed=(exposed+halo)*(1.048-.139*dot(p,p));
        ${sun?'exposed=glass(exposed,coord);':''}
        gl_FragColor=vec4(exposed,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy+frame,vec2(.06711,.005838))))-.5;
        gl_FragColor.rgb=clamp((gl_FragColor.rgb-.4)*1.046+.405+grain*.012,0.,1.);
      }
    `
  })
  const add = new T.Mesh(plane,develop), print=new T.Mesh(plane,finish)
  return (frame:number,samples:number,move:(t:number,probe:boolean,step:number,count:number)=>void)=>{
    renderer.setRenderTarget(stock)
    renderer.clear()
    stock.texture.generateMipmaps=false
    develop.uniforms.weight.value=1/samples
    for(let step=0;step<samples;step++){
      const shortPan=(take==='rain31'&&frame>=218)||(take==='sprint31'&&frame>=633&&frame<681)
        ||(witness&&frame>=180&&frame<348)||(fullLap&&frame>=348)
      const wheel=take==='rain31'&&frame>=67&&frame<108
      const shutter=speed?(frame<96?.42:frame>=204&&frame<229||frame>=636&&frame<659?.216:.37):requested==='pass81'||requested==='start81'?.31:requested==='flag81'?(frame>=374?.205:.315):pursuit?(take==='rain31'&&frame>=168?.235:take==='rain31'&&frame>=48&&frame<84?.20:.36):take==='river'?.29:take==='pickups'?.3:take==='finishRoll'?.23:passage?(take==='wake'&&frame>=175?.23:.37):
        wheel?.215:shortPan?.26:(take==='paris'&&frame>=222)||(take==='crest'&&frame>=1227)?.324:.48
      const t=(frame+(relay || chapter ? .5-shutter*.5 : 0)+shutter*(step+.5)/samples)/24
      move(t,step===0 || ((relay || !!chapter) && step===Math.floor(samples/2)),step,samples)
      renderer.setRenderTarget(raw)
      renderer.render(scene,camera)
      stock.texture.generateMipmaps=step===samples-1
      renderer.setRenderTarget(stock)
      renderer.autoClear=false
      renderer.render(add,lens)
      renderer.autoClear=true
    }
    finish.uniforms.frame.value=frame
    if(sun){
      const solar=finish.uniforms.solar.value
      solar.subVectors(sun.position,sun.target.position).normalize().multiplyScalar(490).add(camera.position).project(camera)
      if(solar.z>1)solar.set(-2,-2,0)
      else solar.set(.5+.5*solar.x,.5+.5*solar.y,.01065*camera.projectionMatrix.elements[5])
      finish.uniforms.approach.value=take==='alpine'||fullLap?0:Math.exp(-.5*((frame+.5-(chapter?1260:360))/4.25)**2)
    }
    renderer.setRenderTarget(null)
    renderer.render(print,lens)
    return (imprint?.(renderer.domElement,frame)??renderer.domElement).toDataURL('image/jpeg',speed?.987:.994).split(',')[1]
  }
}

// The monitor shows a live exposure of the same action at the same instant.
// Only the later river exposure advances the file number.
function finder(move:(t:number,update:boolean,step:number,count:number)=>void,wet:boolean){
  const lcd=new T.WebGLRenderTarget(1440,960,{type:T.HalfFloatType,samples:2})
  const prop=stills(scene,lcd.texture,true,true)
  const expose=film()
  window.expose=(frame,samples)=>expose(frame,samples,(t,update,step,count)=>{
    prop.body.visible=false
    camera.near=.062
    camera.aspect=16/9
    move(t,update,step,count)
    const anchor=camera.position.clone()
    camera.fov=wet?37.8:45.5
    camera.aspect=1.5
    camera.updateProjectionMatrix()
    renderer.setRenderTarget(lcd)
    renderer.render(scene,camera)
    prop.body.visible=true
    camera.near=.008
    camera.aspect=16/9
    const time=wet?15.54+(t*24-175)*.043:16.81-(t*24-1114)*.044
    const focus=prop.pose(time,camera,anchor,wet?3.49:.375)
    aperture(camera,focus,step,count,.0013)
  })
}

async function prepare(){
  scene.userData.impulseStreet=requested==='blue81'||requested==='rain81'
  const {loader,partner,car,maps,masonry,sky,rivals,parked}=await models()
  const sun=lighting()
  if(speed&&sky&&rivals){
    const move=await streetRun(scene,renderer,camera,car,maps,sun,sky,rivals,loader)
    const expose=film(sun)
    window.expose=(frame,samples)=>expose(frame,samples,move)
    return
  }
  if((requested==='flag81'||requested==='start81')&&sky&&rivals){
    const move=await (requested==='flag81'?flag:start)(scene,camera,car,maps,sun,sky,rivals)
    const expose=film(sun)
    window.expose=(frame,samples)=>expose(frame,samples,move)
    return
  }
  if(requested==='pass81'&&sky&&parked&&rivals){
    const move=await pass(scene,renderer,camera,car,partner,parked[0],maps,sun,sky,rivals)
    const expose=film(sun)
    window.expose=(frame,samples)=>expose(frame,samples,move)
    return
  }
  if(pursuit&&sky){
    const wet=take==='rain31'
    const drive=await sprint(scene,renderer,camera,car,partner,maps,masonry[1],sun,sky,parked??[],wet)
    if(requested==='rain81')sidewalk(scene,parked!)
    const move:typeof drive=(t,...args)=>drive(t-(requested==='dash81'?2:0),...args)
    const expose=film(wet?undefined:sun)
    window.expose=(frame,samples)=>expose(frame,samples,move)
    return
  }
  if(take==='river'&&sky){
    const shot=lastLight(scene,renderer,camera,car,maps,sun,sky,requested==='river81',rivals)
    const expose=film()
    window.photograph=shot.photo
    if(requested==='river81'){
      window.expose=(frame,samples)=>expose(frame+(frame<54?6:58),samples,shot.move)
      return
    }
    window.expose=(frame,samples)=>expose(frame,samples,shot.move)
    return
  }
  if(passage&&sky){
    const shot=take==='launch'?launch(scene,renderer,camera,car,parked![0],maps,sun)
      :take==='escarpment'?await passageRidge(scene,renderer,camera,car,parked![0],maps,sun,sky)
      :await passageStreet(take==='wake',scene,renderer,camera,car,parked![0],maps,masonry[1],sun,sky)
    if(requested==='rainFinder')return finder(shot.move,true)
    const expose=film(take==='causeway'?sun:undefined)
    window.passageTake=shot.take
    window.expose=(frame,samples)=>expose(frame,samples,shot.move)
    return
  }
  if(witness&&sky){
    const shot=await lastFrame(scene,renderer,camera,car,parked![0],maps,sun,sky,
      take!=='lastFrame',take==='finishRoll',take==='pickups')
    const expose=film(sun)
    if(take!=='pickups'&&take!=='finishRoll')imprint=shot.imprint
    window.photograph=shot.photo
    window.raceTake=shot.take
    window.expose=(frame,samples)=>expose(frame,samples,shot.move)
    return
  }
  if(isChasingLight(take) && sky){
    const move=await chasingLight(take,scene,renderer,camera,car,maps,masonry,sun,sky,rivals,parked)
    if(requested==='blue81')sidewalk(scene,parked!,true)
    if(requested==='finder')return finder(move,false)
    const expose=film(take==='rain31'?undefined:sun)
    window.expose=(frame,samples)=>expose(frame,samples,move)
    return
  }
  if(relay){
    const move=await relayTake(set,scene,renderer,camera,car,maps,masonry,sun,sky)
    const expose=film(sunset?sun:undefined)
    window.expose=(frame,samples)=>expose(frame,samples,move)
    return
  }
  const dust=highland?mountain(scene,maps):undefined
  if(!highland)city(scene,maps)
  const target=new T.WebGLCubeRenderTarget(256,{
    type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter
  })
  const probe=new T.CubeCamera(.1,552,target)
  const drive=rig(scene,car,highland,target.texture)
  const expose=film()
  const direction=new T.Vector3(highland?-.21:-.026,highland?.255:.134,-1).normalize()
  window.expose=(n,samples)=>expose(n,samples,(t,update)=>{
    const {yaw,pitch,turn}=drive(travel(t))
    dust?.(t,travel)
    lens(car,t,yaw,pitch,turn)
    sun.target.position.copy(car.position)
    sun.position.copy(car.position).addScaledVector(direction,85)
    if(update){
      car.visible=false
      probe.position.copy(car.position)
      probe.position.y+=.92
      renderer.shadowMap.autoUpdate=!sun.shadow.map
      probe.update(renderer,scene)
      renderer.shadowMap.autoUpdate=true
      car.visible=true
    }
  })
}
window.prepare=prepare()
