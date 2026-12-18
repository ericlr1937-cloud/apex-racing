import * as T from 'three'

// Outside view of the 458. The adapted steering column is at (-.346,.799,-.346).
export function spiderDriver() {
  const driver=new T.Group()
  driver.name='458 driver'
  driver.position.set(-.346,0,0)
  const shell=new T.MeshPhysicalMaterial({color:0xe7e6e0,roughness:.24,clearcoat:.89})
  const visor=new T.MeshPhysicalMaterial({color:0x182431,metalness:.78,roughness:.13,clearcoat:.98})
  const suit=new T.MeshStandardMaterial({color:0x10131b,roughness:.87})
  const tape=new T.MeshStandardMaterial({color:0xea5125,roughness:.48})
  const sphere=new T.SphereGeometry(1,32,18)
  const form=(mat:T.Material,x:number,y:number,z:number,a:number,b:number,c:number,rx=0)=>{
    const mesh=new T.Mesh(sphere,mat)
    mesh.position.set(x,y,z)
    mesh.scale.set(a,b,c)
    mesh.rotation.x=rx
    mesh.castShadow=true
    driver.add(mesh)
    return mesh
  }
  form(suit,0,.615,.205,.207,.312,.141,.18)
  form(suit,0,.796,.207,.247,.108,.141)
  for(const k of [-1,1]){
    form(suit,k*.206,.698,.103,.068,.16,.077,.65)
    form(suit,k*.186,.722,-.13,.06,.218,.057,-1.05)
    form(suit,k*.154,.804,-.315,.049,.07,.06)
    form(tape,k*.094,.702,.095,.026,.17,.019,.22)
  }
  form(suit,0,.872,.195,.102,.12,.1)
  form(shell,0,1.004,.172,.134,.153,.163,-.14)
  form(shell,0,.939,.091,.113,.065,.113)
  form(suit,0,1.011,.1,.137,.072,.123)
  form(visor,0,1.013,.092,.136,.061,.124)
  form(tape,0,1.068,.159,.125,.021,.159)
  for(const k of [-1,1])form(suit,k*.132,1.015,.142,.009,.019,.019)
  return driver
}
