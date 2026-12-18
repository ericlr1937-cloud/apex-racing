import type * as T from 'three'

// Drop normals stay attached to the paint. Derivatives remove the smallest
// beads when the camera pulls back instead of turning them into shimmer.
export function wetClearcoat(mat: T.MeshPhysicalMaterial, water: T.IUniform<number>) {
  const previous = mat.onBeforeCompile, key = mat.customProgramCacheKey()
  mat.customProgramCacheKey = () => key + '-wet-beads'
  mat.onBeforeCompile = function(s, renderer) {
    previous.call(this,s,renderer)
    s.uniforms.coatWater = water
    s.vertexShader = 'varying vec3 panelPos;\n' + s.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\npanelPos = position;')
    s.fragmentShader = `
      varying vec3 panelPos;
      uniform float coatWater;
      float rainBead(vec2 uv) {
        vec3 h = fract(floor(uv).xyx * vec3(.1031,.11369,.13787));
        h += dot(h,h.yxz+19.19);
        h = fract((h.xxy+h.yzz)*h.zyx);
        vec2 r = fract(uv) - (.25 + .5*h.xy);
        r.x -= .24*r.y;
        float d = length(r*vec2(.76,1.));
        return smoothstep(.31,.92,h.z)*pow(max(0.,1.-d/(.067+.122*h.z)),1.48);
      }
    ` + s.fragmentShader.replace('#include <clearcoat_normal_fragment_maps>',`
      #include <clearcoat_normal_fragment_maps>
      #ifdef USE_CLEARCOAT
        if(coatWater > .01 && vViewPosition.z < 6.) {
          vec2 panel = vec2(panelPos.z+.67*panelPos.x, panelPos.y+.36*panelPos.x-.088*panelPos.z);
          vec2 q = panel * vec2(74.,93.);
          float fade = 1.-smoothstep(.06,.32,length(fwidth(q)));
          float drop = rainBead(q)+.37*rainBead(q*2.38+.1);
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 r = cross(dy,clearcoatNormal), b = cross(clearcoatNormal,dx);
          float det = dot(dx,r);
          vec3 slope = r*dFdx(drop) + b*dFdy(drop);
          clearcoatNormal = normalize(clearcoatNormal - sign(det)*slope*
            .00113*fade*coatWater/max(abs(det),1.e-11));
          roughnessFactor *= 1. - .36*fade*drop*coatWater;
        }
      #endif
    `)
  }
}
