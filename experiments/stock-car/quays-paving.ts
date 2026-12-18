import { detail } from './surfaces'

// One 15 m carriageway, four lanes. Use the same linear paint / wear mask
// as the circuits, but measure the milling passes and wheel paths in metres.
export function harbourAsphalt(
  g: CanvasRenderingContext2D, w: number, h: number, survey?: HTMLCanvasElement
) {
  let seed = 3800
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const x = (d: number) => w * (.5 + d / 15)
  const unit = w / 15
  g.fillStyle = '#b8b8b8'
  g.fillRect(0,0,w,h)
  // The four passes don't age evenly. Drainage strips get less traffic.
  for (const [from, to, shade] of [[-7.5,-3.49,185],[-3.49,.38,171],[.38,3.97,182],[3.97,7.5,176]]) {
    g.fillStyle = 'rgb('+shade+' '+shade+' '+shade+')'
    g.fillRect(x(from),0,(to-from)*unit,h)
    for (const d of [from+.014,from+.066]) {
      g.fillStyle = d < from+.05 ? '#19191987' : '#ededed42'
      g.fillRect(x(d),0,unit*.027,h)
    }
    for (const offset of [-.81,.81]) {
      const centre = x((from+to)*.5+offset)
      const line = g.createLinearGradient(centre-unit*.68,0,centre+unit*.68,0)
      for (const [k,opacity] of [[0,0],[.36,.12],[.53,.19],[.74,.08],[1,0]]) {
        line.addColorStop(k,'rgba(15,15,15,'+opacity+')')
      }
      g.fillStyle=line
      g.fillRect(centre-unit*.68,0,unit*1.36,h)
      for (let j=0;j<28;j++) {
        const u=centre+(rand()-.5)*unit*.93, y=h*rand()
        const end=Math.min(h,y+160+rand()*890)
        const streak=g.createLinearGradient(0,y,0,end)
        streak.addColorStop(0,'#10101000')
        streak.addColorStop(.54,'#1010102b')
        streak.addColorStop(1,'#10101000')
        g.strokeStyle=streak
        g.lineWidth=2+rand()*14
        g.beginPath()
        g.moveTo(u,y)
        g.quadraticCurveTo(u+(rand()-.5)*30,(y+end)/2,u+rand()*13-6,end)
        g.stroke()
      }
    }
  }
  // Milled utility cuts, uneven hot sealant and a few hairline branches.
  // Feathered repairs are built into the surface, so the camera can skim them.
  for (let i=0;i<14;i++) {
    const u=x((i%2?1:-1)*(1.15+rand()*5.41)), y=rand()*(h-290)+35
    const width=unit*(.29+rand()*.68), length=38+rand()*195
    g.beginPath()
    for (let k=0;k<=32;k++) {
      const edge=k/8
      const a=Math.min(1,edge,Math.max(0,3-edge))
      const b=Math.max(0,Math.min(1,edge-1,4-edge))
      g.lineTo(u+a*width+rand()*3-b*2,y+b*length+rand()*3+a*5)
    }
    g.closePath()
    g.fillStyle=i%3?'#21212137':'#dedede42'
    g.fill()
    g.lineWidth=2.9
    g.strokeStyle='#24242473'
    g.stroke()
  }
  for(let i=0;i<84;i++) {
    let u=rand()*w,y=rand()*h
    const dx=rand()*11-5.5,dy=rand()*7-2
    g.beginPath()
    g.moveTo(u,y)
    for(let j=0;j<36;j++){
      u+=dx+rand()*11-5.5
      y+=dy+rand()*9-4.5
      g.lineTo(u,y)
    }
    g.strokeStyle=i%5?'#20202062':'#181818a4'
    g.lineWidth=i%5?1.3:3.4
    g.stroke()
  }
  detail(g,survey,w,h,h/2,.98)
  for(const side of [-1,1]) {
    // White shoulder stripe and dashes, buff double centre line.
    const line=(d:number,thickness:number,y:number,height:number,color:string)=>{
      g.fillStyle=color
      g.fillRect(x(side*d-thickness*.5),y,thickness*unit,height)
    }
    line(.147,.124,0,h,'#ee002fc1')
    line(7.375,.15,0,h,'#f500f5d2')
    for (let i=0;i<6;i++) line(3.75,.14,(i+.32)*h/6,h*.35/6,'#ef00efc8')
    // Chips remain in the coverage mask as the paint recedes into the mips.
    for(let j=0;j<4100;j++) {
      const d=[.147,3.75,7.375][j%3]
      g.fillStyle=j%5?'#76767687':'#525252bd'
      g.fillRect(x(side*d)+(rand()-.5)*18,rand()*h,rand()*4.8,1+rand()*8)
    }
  }
}
