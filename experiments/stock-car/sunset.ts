import * as T from 'three'

// The source of the direct light is the brightest texel of the unrotated
// Qwantani sky, column 614, row 238. Keep that bearing in the reflection
// probe and in the projected sun. Only the two sunset shots use this sky.
export function evening(scene:T.Scene,sky:T.Texture,rotation:T.Euler){
  const theta=(614.5/1024-.5)*2*Math.PI, altitude=(.5-238.5/512)*Math.PI
  const sun=new T.Vector3(Math.cos(theta)*Math.cos(altitude),Math.sin(altitude),
    Math.sin(theta)*Math.cos(altitude)).applyEuler(rotation)
  sky.wrapS=T.RepeatWrapping
  sky.minFilter=T.LinearFilter
  const curtain=new T.Mesh(new T.BoxGeometry(2,2,2),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{sky:{value:sky},sun:{value:sun},toSky:{value:new T.Matrix3().setFromMatrix4(
      new T.Matrix4().makeRotationFromEuler(rotation)).transpose()}},
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*ray,1.);
        gl_Position=clip.xyww;
      }`,
    fragmentShader:`
      #include <common>
      varying vec3 ray;
      uniform sampler2D sky;
      uniform vec3 sun;
      uniform mat3 toSky;
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
        vec4 seed=dot(i,vec2(1.,67.))+vec4(0.,1.,67.,68.);
        vec4 a=fract(sin(seed)*438.5313);
        return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
      }
      void main(){
        vec3 d=normalize(ray);
        vec3 east=normalize(cross(sun,vec3(0.,1.,0.)));
        vec2 p=vec2(dot(d,east),dot(d,cross(east,sun)));
        float r=length(d-sun);
        // Preserve cloud texture outside the source. Replace the undersampled
        // solar hotspot before magnification, including in the car's probe.
        vec3 c=texture2D(sky,equirectUv(toSky*d)).rgb;
        vec3 base=c/(vec3(1.)+c*vec3(.15,.27,.5));
        vec3 haze=vec3(.92,.293,.061)*exp(-r*5.7);
        vec2 q=p*vec2(19.,197.);
        float cloud=noise(q)*.47+noise(q*2.38+7.)*.32+noise(q*6.83)*.16+noise(q*14.7)*.05;
        float band=smoothstep(.34,.81,cloud-.12*smoothstep(-.04,.02,p.y));
        vec3 skyLight=base*vec3(.157,.121,.102)+haze;
        skyLight=mix(skyLight,c*.16,smoothstep(.12,.62,r));
        skyLight*=1.-.45*band*exp(-r*3.);
        float disc=1.-smoothstep(.0208,.0217,r);
        float limb=sqrt(max(0.,1.-pow(min(1.,r/.0215),2.)));
        float crown=.43*exp(-r*19.)+1.2*exp(-r*59.);
        vec3 light=vec3(1.,.40,.087)*crown+disc*(.28+.72*limb*limb)*vec3(12.,6.45,2.15);
        light*=exp(-vec3(.68,1.32,2.36)*band);
        gl_FragColor=vec4(skyLight+light,1.);
      }`
  }))
  curtain.frustumCulled=false
  curtain.renderOrder=-100
  scene.background=null
  scene.add(curtain)
  return sun
}

// Measure the actual solar image in the exposed negative. Both the bridge
// and the hills can occlude it. Keep the glints on the optical axis.
export const glare = `
uniform vec3 solar;
uniform float approach;
vec3 glass(vec3 rgb,vec2 uv){
  vec2 aspect=vec2(1.77777778,1.);
  vec2 axis=(solar.xy-.5)*aspect;
  vec2 fromSun=(uv-solar.xy)*aspect;
  float radius=solar.z;
  float r=length(fromSun);
  float glint=0.;
  for(int k=0;k<9;k++){
    float a=float(k)*2.39996;
    vec2 tap=solar.xy+vec2(cos(a),sin(a))*radius*sqrt(float(k)/9.)*.75/aspect;
    float strength=textureLod(source,tap,2.).g;
    glint+=smoothstep(1.34,3.2,strength)/9.;
  }
  vec2 fade=smoothstep(vec2(-.08),vec2(.045),min(solar.xy,1.-solar.xy));
  glint*=fade.x*fade.y;
  float ring=abs(r-radius);
  float beam=exp(-r*1.74)*exp(-abs(fromSun.y)*182.);
  vec3 flare=vec3(.95,.358,.092)*(.031/(.065+r*r*5.3)+.33*exp(-r*9.));
  flare+=vec3(.93,.57,.23)*(.22*beam+.16*exp(-ring*59.));
  // Rings reflected by two lens elements lose contrast near the optical centre.
  vec2 ghost=fromSun+1.68*axis;
  float g=length(ghost);
  float fleck=length(fromSun+2.36*axis);
  float edge=length(fromSun+2.97*axis);
  flare+=smoothstep(.15,.48,length(axis))*(
    vec3(.15,.41,.43)*(.065*exp(-g*34.)+.023*exp(-abs(g-.082)*160.))+
    vec3(.33,.093,.038)*(.226*exp(-fleck*37.)+.06*exp(-abs(edge-.213)*64.)));
  float veil=approach*(.38+.72*approach);
  flare+=vec3(1.08,.417,.11)*veil*exp(-r*1.27);
  // The iris closes a little as the source takes over the frame.
  return rgb*(1.-.28*glint-.14*approach)+glint*flare;
}
`

// Film the same patch of sky through the cut, with a continuous angular drift.
// The camera is still travelling forward. The car drops below the frame while
// the focus racks to infinity, then the second car rises into view.
export function crossSun(camera:T.PerspectiveCamera,sun:T.Vector3,t:number,focus:number){
  const lock=T.MathUtils.smootherstep(t,13.91,14.77)*(1-T.MathUtils.smootherstep(t,15.16,15.73))
  if(!lock)return focus
  const dt=t-15
  const push=Math.exp(-.5*(dt/.197)**2)
  camera.fov=T.MathUtils.lerp(camera.fov,1.17,push)
  const half=Math.tan(camera.fov*Math.PI/360)
  const axis=new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().lookAt(new T.Vector3(),sun,camera.up))
  const drift=new T.Euler(-half*(.16-.42*dt),half*(.11-.54*dt),-.038-.065*dt,'YXZ')
  axis.multiply(new T.Quaternion().setFromEuler(drift))
  camera.quaternion.slerp(axis,lock)
  return 1/((1-lock)/focus+lock/490)
}
