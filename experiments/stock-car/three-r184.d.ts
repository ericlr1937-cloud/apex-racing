// The parent workspace still exposes @types/three r160 for its Three.js r184 runtime.
declare module 'three/addons/loaders/HDRLoader.js' {
  import { DataTextureLoader } from 'three'
  export class HDRLoader extends DataTextureLoader {}
}
