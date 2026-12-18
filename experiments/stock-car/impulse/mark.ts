import * as T from 'three'
import { finish } from '../race'
import { point, stamp } from '../track'

function stencil(){
  return stamp(1536,1024,g=>{
    // The same italic face as the APEX bridge and the wheel lettering.
    // Fit the ink, including the italic overhang, inside the surveyed margins.
    function line(text:string,top:number,w:number,h:number){
      g.save()
      g.font='italic 900 400px "Arial Black", Arial, sans-serif'
      const m=g.measureText(text)
      g.translate((1536-w)*.5,top)
      g.scale(w/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight),
        h/(m.actualBoundingBoxAscent+m.actualBoundingBoxDescent))
      g.fillStyle='#f7f4e9'
      g.fillText(text,m.actualBoundingBoxLeft,m.actualBoundingBoxAscent)
      g.restore()
    }
    line('APEX',42,1450,547)
    line('RACING',676,1108,300)
    g.fillStyle='#ff671d'
    for(const x of [73,1342]){
      g.save()
      g.translate(x,678)
      g.transform(1,0,-.166,1,0,0)
      for(let k=0;k<2;k++)g.fillRect(k*79,0,58,296)
      g.restore()
    }
  })
}

// Project the stencil into the existing Shanghai road shader. Tyre rubber,
// grain, banking, moving shadows and warm reflections all cross the paint.
export function mark(scene:T.Scene):void{
  const road=scene.children.find(o=>o instanceof T.Mesh && o.geometry.hasAttribute('lineOffset'))
  if(!(road instanceof T.Mesh) || !(road.material instanceof T.MeshStandardMaterial))
    throw Error('Shanghai racing surface missing')
  const material=road.material, prior=material.onBeforeCompile
  const key=material.customProgramCacheKey()
  const at=finish+31.5
  const origin=point(at,0)
  const right=point(at,1).sub(origin).normalize().divideScalar(12.8)
  const along=point(at+1,0).sub(point(at-1,0)).normalize().divideScalar(13.6)
  const sign=stencil()
  material.customProgramCacheKey=()=>key+'-finish-paint'
  material.onBeforeCompile=function(shader,renderer){
    prior.call(this,shader,renderer)
    Object.assign(shader.uniforms,{
      paintOrigin:{value:origin},paintRight:{value:right},paintAlong:{value:along},roadInk:{value:sign}
    })
    shader.vertexShader=`
      uniform vec3 paintOrigin,paintRight,paintAlong;
      varying vec2 inkUV;
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 offsetFromSign=position-paintOrigin;
      inkUV=.5+vec2(dot(offsetFromSign,paintRight),dot(offsetFromSign,paintAlong));
    `)
    shader.fragmentShader='uniform sampler2D roadInk; varying vec2 inkUV;\n'+
      shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        vec4 ink=texture2D(roadInk,inkUV);
        float cover=ink.a*(.94-.17*groove);
        diffuseColor.rgb=mix(diffuseColor.rgb,ink.rgb*(.50+1.6*diffuseColor.g),cover);
        #include <roughnessmap_fragment>
      `)
  }
  material.needsUpdate=true
}
