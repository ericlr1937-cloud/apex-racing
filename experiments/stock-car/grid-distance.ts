import * as T from 'three'

// One paint cut for every level so the team colours stay in place on approach.
export const patternFor = (name: string) => ['McLaren', 'Mercedes', 'Red Bull', 'Ferrari'].indexOf(name) + 1
export const paintCut = `
  vec3 livery(vec3 shell, vec3 basePaint, vec3 panel, vec3 lineColor, float sweep, float pattern) {
    float sideDist=abs(shell.x);
    float edge=sideDist + .19*shell.z - .38*shell.y - sweep;
    if(shell.z < -1.25) edge=sideDist - .68 + .25*(shell.z+2.5);
    if(shell.z > 2.23) edge=sideDist - .41 + .4*(shell.y-.85);
    float aa=clamp(fwidth(edge),.001,.042);
    vec3 coat=mix(basePaint,panel,smoothstep(-aa,aa,edge));
    float pin=1.-smoothstep(.014-aa,.014+aa,abs(edge+.042));
    vec3 graphite=vec3(.009,.011,.015);
    if (pattern==1.) {
      // Papaya spine, exposed graphite on the shoulders and a dark rear flap.
      float cut=shell.y+.25*shell.z-.965-.65*sideDist;
      float top=smoothstep(-aa,aa,cut)*step(.25,shell.z);
      coat=mix(coat,graphite,top);
      if(shell.z>2.21) return graphite;
      return mix(coat,lineColor,pin);
    }
    if (pattern==2.) {
      float split=shell.y+.09*shell.z-.591;
      float silver=smoothstep(-aa,aa,split);
      vec3 silverBody=mix(basePaint,panel,silver);
      float ribbon=1.-smoothstep(.017-aa,.017+aa,abs(split+.025));
      if(shell.z>2.21) return graphite;
      if(shell.z<-.70) return mix(basePaint,lineColor,pin);
      return mix(silverBody,lineColor,ribbon);
    }
    if (pattern==3.) {
      if(shell.z< -1.99 && sideDist<.16) return lineColor;
      if(shell.z>2.21) return basePaint;
      float halo=smoothstep(.64,.71,shell.y)*step(.26,shell.z);
      return mix(mix(basePaint,panel,pin),lineColor,halo*.88);
    }
    if (pattern==4.) {
      float band=shell.y+.214*shell.z;
      float white=smoothstep(.838-aa,.838+aa,band)*step(.32,shell.z)*step(shell.z,1.9);
      return mix(basePaint,panel,white);
    }
    return mix(coat,lineColor,pin);
  }
`

export function distanceCars(scene: T.Object3D, data: Uint8Array, capacity: number) {
  let start = data.byteOffset
  const material = new T.MeshStandardMaterial({ side: T.DoubleSide })
  material.onBeforeCompile = (shader) => {
    const varying = `
      varying vec4 shellId;
      varying vec4 bodySweep;
      varying vec4 sidePaint;
      varying vec3 stripe;
      varying vec3 markings;
    `
    shader.vertexShader =
      varying +
      `
      attribute float surfaceId;
      attribute vec4 bodyColor;
      attribute vec4 sideColor;
      attribute vec3 ink;
      attribute vec3 accent;
    ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      shellId=vec4(position,surfaceId);
      bodySweep=bodyColor;
      sidePaint=sideColor;
      stripe=accent;
      markings=ink;
    `,
      )
    shader.fragmentShader =
      varying +
      paintCut +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float id=shellId.w;
      vec3 skin=livery(shellId.xyz,bodySweep.rgb,sidePaint.rgb,stripe,bodySweep.w,floor(sidePaint.w+.5));
      vec3 finish=vec3(.005,.006,.009);
      if(id<.5)finish=skin;
      else if(id<1.5)finish=vec3(.018,.021,.029);
      else if(id<2.5)finish=vec3(.013,.014,.016);
      else if(id<3.5)finish=vec3(.065,.07,.091);
      else if(id>4.5 && id<5.5)finish=markings;
      else if(id>5.5 && id<6.5)finish=vec3(.81);
      else if(id>6.5 && id<7.5)finish=vec3(.016,.105,.29);
      else if(id>8.5 && id<9.5)finish=vec3(.8,.01,.004);
      else if(id>9.5)finish=vec3(1.,.6,.03);
      diffuseColor.rgb=finish*(.67+.33*smoothstep(.04,.46,shellId.y));
    `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
      #include <roughnessmap_fragment>
      roughnessFactor=id<.5?.22:(abs(id-2.)<.5||abs(id-4.)<.5?.78:.36);
    `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
      #include <metalnessmap_fragment>
      metalnessFactor=id<.5?.39:(abs(id-2.)<.5||abs(id-4.)<.5?.0:.47);
    `,
        )
  }
  function batch(label: string) {
    const [count, n] = new Uint32Array(data.buffer, start, 2)
    start += 8
    const packed = new T.InterleavedBuffer(new Float32Array(data.buffer, start, count * 7), 7)
    start += count * 28
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.InterleavedBufferAttribute(packed, 3, 0))
    geo.setAttribute('normal', new T.InterleavedBufferAttribute(packed, 3, 3))
    geo.setAttribute('surfaceId', new T.InterleavedBufferAttribute(packed, 1, 6))
    geo.setIndex(new T.BufferAttribute(new Uint16Array(data.buffer, start, n), 1))
    start += (n + (n % 2)) * 2
    const channels = ['bodyColor', 'sideColor', 'accent', 'ink'].map((name, i) => {
      const width = i < 2 ? 4 : 3
      const a = new T.InstancedBufferAttribute(new Float32Array(capacity * width), width)
      a.setUsage(T.DynamicDrawUsage)
      geo.setAttribute(name, a)
      return a
    })
    const mesh = new T.InstancedMesh(geo, material, capacity)
    mesh.name = label
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    scene.add(mesh)
    return {
      reset() {
        mesh.count = 0
      },
      submit(matrix: T.Matrix4, colors: T.Color[], sweep: number, pattern: number) {
        const index = mesh.count++
        mesh.setMatrixAt(index, matrix)
        for (let i = 0; i < 4; i++) {
          const c = colors[i]
          channels[i].setXYZ(index, c.r, c.g, c.b)
        }
        channels[0].setW(index, sweep)
        channels[1].setW(index, pattern)
      },
      flush() {
        mesh.visible = mesh.count > 0
        if (!mesh.visible) return
        mesh.instanceMatrix.needsUpdate = true
        for (const a of channels) a.needsUpdate = true
      },
    }
  }
  return [batch('Pack / mid'), batch('Pack / distance')]
}
