import * as T from 'three'

// One linear scene render. Depth and colour are resolved together before
// lens effects. Output goes through the renderer's ACES transform only once.
export function filmLens(renderer: T.WebGLRenderer) {
  const depth = new T.DepthTexture(1,1,T.UnsignedIntType)
  const wide = renderer.extensions.has('EXT_color_buffer_float')
  const frame = new T.WebGLRenderTarget(1,1,{
    type: wide ? T.HalfFloatType : T.UnsignedByteType, depthTexture: depth,
    samples: Math.min(4, renderer.capabilities.maxSamples)
  })
  const uniforms = {
    negative:{value:frame.texture}, zBuffer:{value:depth},
    resolution:{value:new T.Vector2()}, range:{value:new T.Vector2()},
    focus:{value:2}, iris:{value:0}, stamp:{value:0}
  }
  const quad = new T.Mesh(new T.PlaneGeometry(2,2), new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 coord;
      void main(){ coord=uv;gl_Position=vec4(position.xy,0.,1.); }`,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D negative, zBuffer;
      uniform vec2 resolution, range;
      uniform float focus, iris, stamp;
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
      float distanceAt(vec2 q){
        return range.x*range.y / (range.y-texture2D(zBuffer,q).r*(range.y-range.x));
      }
      vec3 colour(vec2 q){return min(texture2D(negative,q).rgb,vec3(14.));}
      void main(){
        vec2 uv=coord;
        vec2 pixel=1./resolution;
        vec3 base=colour(uv);
        vec3 halo=vec3(0.);
        float noise=hash(gl_FragCoord.xy);
        float z=distanceAt(uv);
        float coc=min(9.,abs(1./z-1./focus)*iris*395.);
        float r=coc*resolution.y/1080.;
        float angle=noise*6.283185;
        vec2 dir=vec2(cos(angle),sin(angle));
        mat2 turn=mat2(-.73737,.67549,-.67549,-.73737);
        if(r>.5){
          vec3 sum=base;
          float w=1.;
          for(int i=0;i<16;i++){
            dir=turn*dir;
            vec2 q=uv+pixel*dir*sqrt((float(i)+.5)/16.)*r;
            float tap=distanceAt(q);
            float weight=z>focus ? smoothstep(focus*.93,focus*1.08,tap) : 1.;
            sum+=colour(q)*weight;
            w+=weight;
          }
          base=mix(base,sum/w,smoothstep(.5,1.4,r));
        }
        for(int i=0;i<8;i++){
          dir=turn*dir;
          vec2 offset=dir*(1.5+float(i)*1.75)*vec2(1.74,1.)/1080.;
          vec3 sampleRGB=colour(uv+offset);
          halo+=max(sampleRGB-vec3(.83),vec3(0.))*.009;
        }
        vec2 edge=(uv-.5)*vec2(1.08,1.);
        base+=halo*vec3(1.,.84,.68);
        base*=1.-.32*dot(edge,edge);
        gl_FragColor=vec4(base,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 c=gl_FragColor.rgb;
        float luma=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(luma),c,1.035);
        c=(c-.43)*1.045+.43;
        c+=vec3(-.009,.002,.014)*pow(1.-luma,2.)+vec3(.014,.004,-.014)*luma*luma;
        c=max(c,vec3(.006,.008,.012));
        c+=(hash(gl_FragCoord.xy+mod(floor(stamp*24.),83.))-.5)*.012;
        gl_FragColor.rgb=c;
      }`
  }))
  quad.frustumCulled=false
  const camera = new T.Camera()
  return {
    begin() {
      renderer.getDrawingBufferSize(uniforms.resolution.value)
      const {x,y}=uniforms.resolution.value
      frame.setSize(x,y)
      renderer.setRenderTarget(frame)
    },
    end(view:T.PerspectiveCamera, focus:number, iris:number, seconds:number) {
      uniforms.focus.value=Math.max(.1,focus)
      uniforms.iris.value=iris
      uniforms.stamp.value=seconds
      uniforms.range.value.set(view.near,view.far)
      renderer.setRenderTarget(null)
      renderer.render(quad,camera)
    },
    dispose(){ frame.dispose(); quad.geometry.dispose();quad.material.dispose() }
  }
}
