import type { MeshStandardMaterial } from 'three'

// The shop tiles are one-point perspectives. Intersect the view ray with a
// 12 x 5.6 x 2.7 m recess, then project that hit back into the painted room.
// The door frame stays at street level as the back wall moves past it.
export function glazing(material: MeshStandardMaterial) {
  material.customProgramCacheKey = () => 'quay-glazing-v2'
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <map_fragment>', '')
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        vec2 atlas = vec2(vMapUv.x, 1.0 - vMapUv.y) * 2048.0;
        vec2 pixel = fwidth(atlas);
        float kind = floor(atlas.x / 512.0);
        atlas.x -= 512.0 * kind;
        vec3 vertical = viewMatrix[1].xyz;
        vec3 side = cross(vertical, normal);
        float viewCos = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
        // Project a second curtain wall across the street. The reflected
        // image slides in world space while the interior recedes behind the
        // frames. Sky, sun and distant highlights still come from the IBL.
        vec3 street = vec3(0.0);
        float nearGlass = 1.0 - smoothstep(36.0, 78.0, length(vViewPosition));
        if (nearGlass > 0.0) {
          vec3 origin = (viewMatrix * vec4(cameraPosition, 0.0)).xyz - vViewPosition;
          vec2 hit = vec2(dot(origin, side), dot(origin, vertical)) -
            vec2(dot(vViewPosition, side), dot(vViewPosition, vertical)) *
            (26.0 / max(0.2, dot(normal, vViewPosition)));
          vec2 curtain = hit / vec2(32.0, 116.8);
          vec2 ratio = vec2(0.241, 0.74);
          vec2 opposite = vec2(0.005,0.255) + vec2(fract(curtain.x), clamp(curtain.y,0.0,1.0))*ratio;
          vec3 tower = textureGrad(map, opposite, dFdx(curtain)*ratio, dFdy(curtain)*ratio).rgb;
          float horizon = smoothstep(-1.0, 2.0, hit.y) * (1.0-smoothstep(21.0, 42.0, hit.y));
          street = tower * nearGlass * horizon * (0.66-0.43*viewCos);
        }
        if (atlas.y > 1536.0) {
          vec2 pane = (atlas - vec2(3.0, 1539.0)) / vec2(506.0, 250.0);
          vec2 slope = vec2(-dot(vViewPosition, side), dot(vViewPosition, vertical))
            / max(0.01, dot(vViewPosition, normal)) * vec2(0.225, 0.48);
          vec2 distanceToWall = mix(pane, 1.0 - pane, step(vec2(0.0), slope))
            / max(abs(slope), vec2(0.0001));
          float depth = min(1.0, min(distanceToWall.x, distanceToWall.y));
          vec2 projected = (pane - 0.5 + slope * depth) / (1.0 + 0.46 * depth) + 0.5;
          vec2 roomUV = vec2(kind * 512.0 + 3.0, 2048.0 - 1539.0) + projected * vec2(506.0, -250.0);
          vec3 room = texture2D(map, roomUV / 2048.0).rgb;
          vec2 edge = min(pane, 1.0 - pane) * vec2(506.0, 250.0);
          float pitch = 506.0 / (kind == 1.0 ? 8.0 : 6.0);
          float bar = abs(mod(pane.x * 506.0 + pitch * 0.5, pitch) - pitch * 0.5);
          float upright = min(bar - 1.7, edge.x - 7.0);
          float crossbar = min(abs(atlas.y - 1624.0) - 2.0, edge.y - 10.0);
          vec2 aa = max(pixel, vec2(0.7));
          float windowMask = smoothstep(-aa.x, aa.x, upright) * smoothstep(-aa.y, aa.y, crossbar);
          vec3 trim = mix(vec3(0.018,0.026,0.029), vec3(0.3,0.246,0.162), step(0.4, upright));
          diffuseColor.rgb *= mix(trim, vec3(0.043,0.067,0.078) + room * 0.21, windowMask);
          totalEmissiveRadiance = (room * (0.16 + 0.74 * viewCos) + street) * windowMask;
          roughnessFactor = mix(0.51, 0.134, windowMask);
          metalnessFactor = mix(0.18, 0.39, windowMask);
        } else {
          vec3 surface = texture2D(map, vMapUv).rgb;
          diffuseColor.rgb *= surface;
          vec2 span = vec2(512.0 / (kind == 2.0 ? 16.0 : 12.0), 48.0);
          vec2 local = mod(atlas, span);
          vec2 border = kind == 1.0 ? vec2(8.0,13.0) : (kind == 2.0 ? vec2(6.0,5.0) :
            (kind == 3.0 ? vec2(2.0,9.0) : vec2(3.0,4.0)));
          float nearWeight = 1.0 - smoothstep(3.0, 13.0, max(pixel.x, pixel.y));
          vec2 coverage = smoothstep(border - 1.0, border + 1.0, local);
          float glass = mix(0.72, coverage.x * coverage.y, nearWeight);
          vec2 bow = (local / span - 0.5) * 0.044;
          normal = normalize(normal + (side * bow.x - vertical * bow.y) * glass * nearWeight);
          roughnessFactor = mix(0.53, 0.155, glass);
          metalnessFactor = mix(0.09, 0.44, glass);
          totalEmissiveRadiance = street * glass * 0.54 +
            surface * (0.061 + glass * 1.48 * max(0.0, surface.r - surface.b));
        }
      `)
  }
}
