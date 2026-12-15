// Dimensions measured from the exported source meshes, in metres.
// Each entry uses the same contract as fleet.ts; visual admission remains with the owner.
export const expansion: {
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
    id: 'veneno',
    name: 'Veneno',
    tag: 'Lamborghini',
    file: 'assets/expansion/veneno.glb',
    frontAxle: 1.2318,
    rearAxle: 1.5882,
    radius: 0.3426,
    halfLength: 2.5097,
    halfWidth: 1.1179,
    colors: [0xc9c9c4, 0xc8202f, 0x1e2832, 0xe4aa25],
    author: 'hasapeta · CryHam',
    license: 'CC BY',
    source:
      'https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/Y7/about.txt',
  },
  {
    id: 'focus',
    name: 'Focus',
    tag: 'Ford',
    file: 'assets/expansion/focus.glb',
    frontAxle: 1.0728,
    rearAxle: 1.4372,
    radius: 0.3034,
    halfLength: 2.0298,
    halfWidth: 0.916,
    colors: [0x174c9f, 0xe5e7e1, 0xc02e24, 0xf0a824],
    author: 'Neubi · CryHam',
    license: 'CC BY-SA',
    source:
      'https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FN/about.txt',
  },
  {
    id: 'wrx',
    name: 'Impreza WRX STI',
    tag: 'Subaru',
    file: 'assets/expansion/wrx.glb',
    frontAxle: 1.2146,
    rearAxle: 1.4054,
    radius: 0.3398,
    halfLength: 2.2071,
    halfWidth: 0.9919,
    colors: [0x1b50af, 0xdfe6e7, 0xc42e34, 0x25292f],
    author: 'lubomircenovsky · Tapio · CryHam',
    license: 'CC BY-SA 3.0',
    source:
      'https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/S8/about.txt',
  },
  {
    id: 'leszkikrov',
    name: 'Leszkikrov 4X4',
    tag: '原创越野车',
    file: 'assets/expansion/leszkikrov.glb',
    frontAxle: 1.3775,
    rearAxle: 1.3625,
    radius: 0.4172,
    halfLength: 2.2487,
    halfWidth: 1.0337,
    colors: [0x547044, 0xe2bd78, 0x32393a, 0xd9dada],
    author: 'clarabox · CryHam',
    license: 'CC0',
    source:
      'https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/LK4/about.txt',
  },
  {
    id: 'ford',
    name: 'Ford FR4',
    tag: '经典车',
    file: 'assets/expansion/ford.glb',
    frontAxle: 1.3658,
    rearAxle: 1.1642,
    radius: 0.3857,
    halfLength: 2.1136,
    halfWidth: 1.1481,
    colors: [0x133d6b, 0xd6d0bd, 0x812f27, 0x242727],
    author: 'computergeekman · CryHam',
    license: 'CC BY-SA',
    source:
      'https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FR4/about.txt',
  },
]
