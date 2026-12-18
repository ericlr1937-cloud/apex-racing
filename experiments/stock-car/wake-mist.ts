import * as T from 'three'

type Pose = {a:number,b:number,da:number,db:number,v:number,w:number}

// Samples at 50 Hz in world space. A particle keeps its point of release when
// the driver turns. The same time produces the same spray, even across edits.
const samples = 31
const step = .02
const duration = (samples - 1) * step

const release = `
  uniform vec4 history[${samples}]; // leader x, s, pursuer x, s
  uniform float clock;
  uniform float waterStart;
  attribute vec4 seed;
  varying float gain;

  vec3 contact(int index, float age, float axle, float track, out float pool, out float velocity) {
    float frame = age / ${step};
    int i = min(int(frame), ${samples - 2});
    vec4 a = history[i], b = history[i+1];
    vec2 now = (index & 2) == 0 ? a.xy : a.zw;
    vec2 then = (index & 2) == 0 ? b.xy : b.zw;
    vec2 road = mix(now,then,fract(frame));
    vec2 delta = now-then;
    velocity = max(.01,length(delta)/${step});
    vec2 f = delta / (velocity * ${step});
    vec2 patchPos = road + track*vec2(f.y,-f.x) - axle*f;
    // Both cars encounter the same shallow accumulation on this block.
    pool = smoothstep(29.,35.,patchPos.y)*(1.-smoothstep(45.,55.,patchPos.y));
    return vec3(patchPos.x,.014,-patchPos.y);
  }
`

// Fine spray is carried up in the low pressure behind the bumper. This layer
// absorbs contrast. It does not add light like a self-illuminated exhaust.
const veilVertex = release + `
  varying vec2 coord;
  varying float height;
  void main(){
    float side = (gl_InstanceID & 1) == 0 ? -1. : 1.;
    float u = fract(seed.x + clock/${duration});
    float age = u * ${duration};
    float pool, speed;
    vec3 p = contact(gl_InstanceID,age,1.40,side*.79,pool,speed);
    float air = 1.-exp(-5.*age);
    float flutter = sin(8.*age+6.283*seed.y);
    p.x += age*((seed.y-.43)*5.3*side+.30) + .095*air*flutter;
    p.y += air*(.07+seed.z*(.91+.46*pool)) + .18*age;
    p.z += .19*speed*age*(1.2-seed.w);
    vec4 view = modelViewMatrix*vec4(p,1.);
    vec2 radius = vec2(.068,.043)+vec2(1.93,1.34)*age*(.73+.59*seed.w);
    vec2 offset = position.xy*radius;
    view.xy += offset;
    height = p.y+dot(offset,vec2(viewMatrix[1].xy));
    coord = uv;
    if(seed.y<.5) coord.x=1.-coord.x;
    if(seed.z<.5) coord.y=1.-coord.y;
    gain = (.041+.21*pool)*smoothstep(0.,.045,u)*(1.-smoothstep(.42,1.,u));
    gain *= smoothstep(.18,.84,-view.z)*(.80+.38*seed.w)*smoothstep(waterStart,waterStart+42.,-p.z);
    gl_Position = projectionMatrix*view;
  }
`

const beadsVertex = release + `
  void main(){
    float side = (gl_VertexID & 1) == 0 ? -1. : 1.;
    bool front = (gl_VertexID & 12) == 0;
    float u = fract(seed.x + clock/.32);
    float age = u * .32;
    float pool, speed;
    float lift = seed.z*seed.z;
    float tread = .79+.256*(seed.y-.5);
    vec3 p = contact(gl_VertexID,age,front?-1.38:1.40,side*tread,pool,speed);
    p.x += side*age*((front?2.7:.34)+4.5*(seed.y-.46))+.20*age;
    p.y += age*((.42+lift*(front?1.34:3.25))*(1.+pool*.29)-4.905*age);
    p.z += age*speed*(.045+.45*seed.w);
    vec4 view = modelViewMatrix*vec4(p,1.);
    float size = (.00062+.0018*lift)*projectionMatrix[1][1]*540./max(.15,-view.z);
    gl_PointSize = clamp(size,1.2,5.);
    gain = (.44+.21*pool)*smoothstep(.12,.42,-view.z)*(1.-smoothstep(.33,1.,u));
    gain *= smoothstep(0.,.028,p.y)*clamp(size,.14,1.)*smoothstep(waterStart,waterStart+42.,-p.z);
    gl_Position = projectionMatrix*view;
  }
`

export function wakeMist(scene:T.Scene, pose:(t:number)=>Pose, waterStart=-1e4) {
  const group = new T.Group()
  group.name = 'wake-mist'
  scene.add(group)
  const history = Array.from({length:samples},()=>new T.Vector4())
  const uniforms = {clock:{value:0}, history:{value:history},waterStart:{value:waterStart}}
  let state = 1612
  function random() {
    state = Math.imul(1664525,state)+1013904223 >>> 0
    return state/4294967296
  }
  const seeds = (n:number) => Float32Array.from({length:n*4},random)

  // A soft, broken edge. Bake once rather than evaluating noise in every
  // oversized fragment near the windscreen.
  const n = 128
  const attenuation = new Uint8Array(n*n)
  for(let j=0;j<n;j++) for(let i=0;i<n;i++){
    const x = 2*(i+.5)/n-1, y = 2*(j+.5)/n-1
    const ripple = .11*Math.sin(21*x+13*y)*Math.cos(9*x-18*y)
    const edge = Math.max(0,1-x*x-y*y)
    attenuation[j*n+i] = Math.min(255,Math.round(255*edge*edge*(.67+.52*random()+ripple)))
  }
  const map = new T.DataTexture(attenuation,n,n,T.RedFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const quad = new T.PlaneGeometry(2,2)
  const clouds = new T.InstancedBufferGeometry()
  clouds.index = quad.index
  clouds.setAttribute('position',quad.getAttribute('position'))
  clouds.setAttribute('uv',quad.getAttribute('uv'))
  clouds.instanceCount = 1536
  clouds.setAttribute('seed',new T.InstancedBufferAttribute(seeds(clouds.instanceCount),4))
  const veil = new T.Mesh(clouds,new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{...uniforms,mask:{value:map}},
    vertexShader:veilVertex,
    fragmentShader:`
      uniform sampler2D mask;
      varying vec2 coord;
      varying float gain, height;
      void main(){
        float a = gain*texture2D(mask,coord).r*smoothstep(.0,.085,height);
        gl_FragColor = vec4(mix(vec3(.134,.170,.190),vec3(.36,.45,.53),clamp(height,0.,1.)),a);
      }`
  }))

  const points = new T.BufferGeometry()
  const count = 24576
  points.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
  points.setAttribute('seed',new T.BufferAttribute(seeds(count),4))
  const beads = new T.Points(points,new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms, vertexShader:beadsVertex,
    fragmentShader:`
      varying float gain;
      void main(){
        float a = gain*(1.-smoothstep(.10,.5,length(gl_PointCoord-.5)));
        gl_FragColor = vec4(.76,.86,.98,a);
      }`
  }))
  beads.frustumCulled = veil.frustumCulled = false
  group.add(veil,beads)
  return (t:number) => {
    uniforms.clock.value = t
    for(let i=0;i<samples;i++){
      const {da,a,db,b} = pose(t-i*step)
      history[i].set(da,a,db,b)
    }
  }
}
