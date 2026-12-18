import * as T from 'three'

// Keep preparePortrait's atlas, wheel coordinates, wear and grain. Apply the
// wet compound after the pit-stop colour, which the rig resets on every sample.
function rainTyre(m: T.MeshStandardMaterial) {
  const before = m.onBeforeCompile, key = m.customProgramCacheKey()
  m.customProgramCacheKey = () => key + '-full-wet'
  m.onBeforeCompile = function(shader, renderer) {
    before.call(this, shader, renderer)
    shader.uniforms.compoundInk = {value: new T.Color(0x2189ef)}
    shader.fragmentShader = shader.fragmentShader.replace('#include <metalnessmap_fragment>', `
      #include <metalnessmap_fragment>
      float across = abs(vPart.x) / halfWidth;
      float groove = min(abs(across-.19),abs(across-.58))*halfWidth;
      float aa = max(.0002, fwidth(vPart.x)*.6);
      float channel = 1.-smoothstep(.005-aa,.005+aa,groove);
      float cut = phi*52. + across*(1.2+.45*across) + step(0.,vPart.x)*.5;
      float pitch = max(.012,13.*length(vec2(dot(tangent,dFdx(vPart.yz)),
        dot(tangent,dFdy(vPart.yz))))+2.*aa/halfWidth);
      float lateral = 1.-smoothstep(.092-pitch,.092+pitch,abs(fract(cut)-.5));
      lateral *= (1.-smoothstep(.10,.47,pitch))*smoothstep(.035,.19,across);
      float drain = contact*max(channel*(1.-smoothstep(.005,.024,aa)),lateral);
      diffuseColor.rgb *= (1.-.58*drain)*(.81+.08*grain.g);
      roughnessFactor = mix(.405,.255,contact) + .12*drain + .074*scuff;
    `).replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec3 wetDx = dFdx(-vViewPosition), wetDy = dFdy(-vViewPosition);
      vec3 wetR = cross(wetDy,normal), wetB = cross(normal,wetDx);
      float wetDet = dot(wetDx,wetR);
      vec3 wetSlope = wetR*dFdx(drain) + wetB*dFdy(drain);
      normal = normalize(normal + wetSlope*.0016*sign(wetDet)/max(abs(wetDet),1.e-10));
    `)
  }
  m.needsUpdate = true
}

// One draw for both axles. Each packet has its own clock so subframe sampling,
// hard cuts and rewinding the shot all give the same spray at the same time.
export function contactWater(car: T.Group): (t: number, s: number, speed: number) => void {
  const seen = new Set<T.Material>()
  car.traverse(o => {
    if (!(o instanceof T.Mesh)) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (!(m instanceof T.MeshStandardMaterial) || !m.name.endsWith('_tire') || seen.has(m)) continue
      seen.add(m)
      rainTyre(m)
    }
  })
  const geo = new T.InstancedBufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3))
  geo.setIndex([0,1,2,0,2,3])
  let seed = 8137
  const rnd = () => (seed = seed*16807 % 2147483647) / 2147483647
  const origin: number[] = [], random: number[] = []
  for (const id of ['FL','FR','RL','RR']) {
    const {x,z} = car.getObjectByName('Steer_'+id)!.position
    const rear = id[0] === 'R'
    // Atomised wake, low fan, detached beads and fine spray, in blending order.
    const counts = rear ? [360,1280,610,1450] : [192,940,470,1024]
    counts.forEach((count, kind) => {
      for (let i=0; i<count; i++) {
        origin.push(x,z,rear ? .202 : .152,kind)
        random.push((i+rnd())/count,rnd(),rnd(),rnd())
      }
    })
  }
  // Short-lived jets at the shoulders, then water picked up by the tread.
  // Keep the long wake's sequence unchanged across retakes.
  for (const id of ['FL','FR','RL','RR']) {
    const {x,z} = car.getObjectByName('Steer_'+id)!.position
    const rear = id[0] === 'R'
    for (const kind of [4,5,6]) {
      const count = kind === 4 ? 1540 : 1760
      for (let i=0; i<count; i++) {
        origin.push(x,z,rear ? .202 : .152,kind)
        random.push((i+rnd())/count,rnd(),rnd(),rnd())
      }
    }
  }
  geo.instanceCount = origin.length/4
  geo.setAttribute('axle',new T.InstancedBufferAttribute(new Float32Array(origin),4))
  geo.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(random),4))
  const clock = new T.Vector3()
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{clock:{value:clock}},
    vertexShader:`
      attribute vec4 axle,seed;
      uniform vec3 clock;
      varying vec2 disc;
      varying vec4 shade;
      void main(){
        float side=sign(axle.x), rear=step(0.,axle.y);
        float speed=clock.z, pace=speed/27.;
        bool mist=axle.w<.5, fan=axle.w==1., bead=axle.w==2.;
        bool shoulder=axle.w==4., pickup=axle.w==5., splash=axle.w==6.;
        float wake=smoothstep(8.02,8.72,clock.x);
        float life=(mist?mix(.20,.51+.36*wake,rear):fan?.091:bead?.173:
          shoulder?.029:pickup?.022:splash?.193:.297)*(.72+.56*seed.y);
        float phase=clock.x/life+seed.x, u=fract(phase), age=life*u;
        float roll=fract(seed.z+floor(phase)*.381966);
        float lane=seed.w*2.-1.;
        float birth=clock.y-age*speed-axle.y;
        // Both axles hit the same hollows in the left wheel track.
        // Birth position locks the released water to the street as the car leaves.
        float pool=(1.-smoothstep(.32,1.73,abs(birth-46.2+.35*lane)))+
          .58*(1.-smoothstep(.16,1.07,abs(birth-54.5-.24*lane)));
        pool*=side<0.?1.:.08;
        float flood=.63+.11*sin(birth*1.78+side)+.08*sin(birth*5.6)+.58*pool;
        float lift=(mist?.4+roll*2.96:fan?.31+roll*1.54:.6+roll*roll*4.1)*pace;
        float aft=age*speed*(.67+.36*seed.y);
        float outward=fan?(1.4+fract(seed.z*7.74)*7.9):(.8+seed.y*4.1);
        float spread=age*pace*outward*(lane<-.48?-.56:1.);
        float height=.008+age*(lift-(mist?.44:4.905)*age);
        float swirl=sin(1.7*birth+age*15.+side);
        if(mist){
          spread+=age*(.87*swirl+1.55*lane);
          spread+=wake*age*(2.4*lane+.86*swirl);
          height+=age*(.41+.38*swirl+.65*wake*roll);
        }
        vec3 p=vec3(axle.x+side*(lane*axle.z+spread),height,axle.y+.049+aft);
        float size=mist?.049+age*(.46+.73*seed.z+.33*wake):
          fan?.007+.022*u:bead?.0012+.0038*seed.z:.0007+.0011*seed.z;
        float alpha=mist?(.074-.025*wake):fan?.186:bead?.79:.46;
        if(shoulder||pickup){
          float ripple=.5+.5*sin(68.*birth+side*1.72);
          float fleck=fract(seed.y*34.29+seed.z*81.67);
          if(shoulder){
            // Sideways squeeze begins ahead of the axle. Brake the sideways
            // motion as the sheet breaks up and falls back onto the road.
            float outer=lane<-.72?-1.:1.;
            outward=outer*(.19+.47*seed.y)*speed;
            lift=(.05+.24*roll*roll)*speed*(.82+.36*ripple);
            p.x=axle.x+side*(outer*(axle.z-.029+.032*seed.z)+age*outward*(1.-.24*u));
            p.z=axle.y-.041+.156*seed.z+age*speed*(.35+.45*roll);
            height=.004+.013*seed.z+age*(lift-4.905*age);
            size=(.0011+.0042*fleck*fleck)*(1.-.37*u);
            alpha=.63;
            // At the rim of the sheet some water is carried with the wheel.
            // These slower fragments stay discrete through the camera shutter.
            if(seed.y<.23){
              outward=outer*(.055+.08*seed.z)*speed;
              lift=(.036+.095*roll)*speed;
              p.x=axle.x+side*(outer*(axle.z+.056*seed.z)+age*outward);
              p.z=axle.y+.04+.085*roll+age*speed*.17;
              height=.008+.033*seed.z*roll+age*(lift-4.905*age);
              size=.0009+.0022*fleck;
              alpha=.94;
            }
          }else{
            // Release drops tangentially from the climbing rear edge. The
            // starting point follows the actual .36 m radius of the rubber.
            float angle=.18+.39*roll;
            float arc=.362+.004*fleck;
            float jet=speed*(.72+.26*seed.z);
            outward=lane*(.015+.18*fleck)*speed;
            lift=jet*sin(angle)*(.63+.42*seed.y);
            p.x=axle.x+side*(lane*(axle.z-.012)+age*outward);
            p.z=axle.y+arc*sin(angle)+age*jet*cos(angle);
            height=.36-arc*cos(angle)+age*(lift-4.905*age);
            size=.001+.0038*fleck*fleck;
            alpha=.58*(1.-.48*roll);
            if(seed.z<.19){
              float stream=.5+.5*sin(31.*lane+birth*2.);
              p.z=axle.y+arc*sin(angle)+age*jet*.24+.014+.019*stream;
              height=.36-arc*cos(angle)+age*(.2*lift-4.905*age);
              size=.001+.0023*fleck;
              alpha=.89;
            }
          }
          p.y=height;
          alpha*=.73+.42*ripple;
        }
        if(splash){
          float rnd2=fract(seed.y*74.32+seed.z*2.2);
          float m=fract(seed.x*41.41+seed.z*17.21);
          float energy=pool*(.76+.24*sin(birth*10.8+lane*3.2));
          float drag=age*(1.-.43*u);
          outward=(.042+.19*seed.z)*speed;
          lift=(.086+.33*roll*roll)*speed*(.53+.7*energy);
          height=.018+.032*seed.z+lift*drag-4.905*age*age;
          p=vec3(axle.x+side*(axle.z+.029*lane+drag*outward),height,
            axle.y+.063+age*speed*(.24+.42*seed.y)+.04*roll);
          size=(.0009+.0058*m*m)*(1.-.57*u);
          alpha=energy*(.57+.36*rnd2);
        }else{
          float pressure=.86+.49*pool;
          p.y*=pressure;
          height=p.y;
          size*=mix(1.,pressure,shoulder||pickup?.75:.37);
        }
        vec4 eye=modelViewMatrix*vec4(p,1.);
        // Attenuate subpixel droplets by area, and dissolve fog near the lens.
        float pixel=max(.0001,-eye.z)/(540.*projectionMatrix[1][1]);
        float radius=max(size,pixel*.76);
        alpha*=pow(size/radius,2.)*smoothstep(.08,mist?1.65:.47,-eye.z);
        alpha*=smoothstep(.0,.012,height)*smoothstep(.0,.08,u)*(1.-smoothstep(.24,1.,u));
        alpha*=flood*smoothstep(.03,.69,pace);
        vec2 axis=(mat3(modelViewMatrix)*vec3(side*outward,lift,speed)).xy;
        axis/=max(.001,length(axis));
        vec2 across=vec2(-axis.y,axis.x);
        eye.xy+=radius*(axis*position.x*(mist?1.4:fan?1.56:1.18)+across*position.y);
        gl_Position=projectionMatrix*eye;
        disc=position.xy;
        float sparkle=alpha>.0&&(shoulder||pickup||splash)?1.35*step(.91,fract(seed.x*94.3)):0.;
        shade=vec4(vec3(.43,.54,.65)*(.61+.49*seed.z+(bead?.47:0.)+sparkle),alpha);
      }`,
    fragmentShader:`
      varying vec2 disc;
      varying vec4 shade;
      void main(){
        float edge=max(0.,1.-dot(disc,disc));
        gl_FragColor=vec4(shade.rgb,shade.a*edge*edge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const spray = new T.Mesh(geo,material)
  spray.name = 'Tyre spray'
  spray.renderOrder=8
  spray.frustumCulled = false
  car.add(spray)
  return (t,s,speed) => { clock.set(t,s,Math.max(0,speed)) }
}
