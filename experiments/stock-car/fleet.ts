// Dimensions refer to the exported meshes, in metres. Collisions exclude mirror stalks.
export const fleet: {
  id: string
  name: string
  tag: string
  file: string
  frontAxle: number
  rearAxle: number
  radius: number
  halfLength: number
  halfWidth: number
  colors: number[]
  author: string
  license: string
  source: string
}[] = [
  {
    id: 'brz',
    name: 'BRZ Varis',
    tag: 'Subaru',
    file: 'assets/fleet/brz.glb',
    frontAxle: 1.2177,
    rearAxle: 1.3423,
    radius: 0.3305,
    halfLength: 2.2344,
    halfWidth: 0.955,
    colors: [0x1451c7, 0xfffbeb, 0xb01b30, 0xf5ae0c],
    author: 'Socksthecat · CryHam',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/subaru-brz-varis-8fecd93279644ada9111c5bfa2226327',
  },
  {
    id: 'i20',
    name: 'i20',
    tag: 'Hyundai',
    file: 'assets/fleet/i20.glb',
    frontAxle: 1.2473,
    rearAxle: 1.3327,
    radius: 0.328,
    halfLength: 2.0628,
    halfWidth: 1.01,
    colors: [0x62c9ec, 0xfc5b36, 0xc8e43a, 0x353d50],
    author: 'ANDREO12 · CryHam',
    license: 'CC BY 4.0',
    source: 'https://sketchfab.com/3d-models/hyundai-i20-c1f8bb74d4ef4ec9aa56a6ad159476c3',
  },
  {
    id: 'escudo',
    name: 'Escudo',
    tag: 'Suzuki',
    file: 'assets/fleet/escudo.glb',
    frontAxle: 1.0464,
    rearAxle: 1.2586,
    radius: 0.3241, // Mean of the 0.3112 m front and 0.3370 m rear tyres.
    halfLength: 2.0443,
    halfWidth: 0.9025,
    colors: [0xee2013, 0xffbf14, 0xdedfdc, 0x1b355e],
    author: 'Patrizio Melis (cobe571) · CryHam',
    license: 'CC BY 4.0',
    source: 'https://blendswap.com/blend/3971',
  },
  {
    id: 'h1',
    name: 'H1',
    tag: 'Hummer',
    file: 'assets/fleet/h1.glb',
    frontAxle: 1.503,
    rearAxle: 1.347,
    radius: 0.4141,
    halfLength: 2.0492,
    halfWidth: 0.96,
    colors: [0x52633c, 0xdfb669, 0x282c30, 0xe5e6e3],
    author: 'thiagohenrinrique · julia · BlenderMagic · Kramon · Thiago Henrique · CryHam',
    license: 'CC BY 4.0',
    source: 'https://blendswap.com/blend/8144',
  },
  {
    id: 'lf',
    name: 'LF Tiger',
    tag: '原型赛车',
    file: 'assets/fleet/lf.glb',
    frontAxle: 1.5707,
    rearAxle: 1.2893,
    radius: 0.3599,
    halfLength: 2.5789,
    halfWidth: 1.077,
    colors: [0xff7b17, 0x13b4a3, 0xe1e4e8, 0x543190],
    author: 'MasterLife',
    license: 'CC BY',
    source: 'https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/LF/about.txt',
  },
]
