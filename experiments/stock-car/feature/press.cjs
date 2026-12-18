// Rebuild the in-memory face and iris atlases for portrait.js with Node and ffmpeg.
// node experiments/stock-car/feature/press.cjs /path/to/mpfb/data
// MakeHuman system assets, CC0. The two .mhmat files record the September
// 2020 CC0 release by Data Collection AB, Joel Palmius and Jonas Hauquier.
// https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html
// https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html
const {readFileSync,writeFileSync}=require('node:fs')
const {join}=require('node:path')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const {deflateSync}=require('node:zlib')

function region(material,digest,layout,width,height){
  const dir=join(process.argv[2],material)
  const source=readFileSync(dir+'.mhmat','utf8')
  const file=join(dir,'..',source.match(/^diffuseTexture (\S+)/m)[1])
  if(!source.includes('explicitly released as CC0') ||
     createHash('sha256').update(readFileSync(file)).digest('hex')!==digest)
    throw Error('Check material version, license and UV placement for '+file)
  const rgba=execFileSync('ffmpeg',['-v','error','-i',file,'-vf',layout,'-pix_fmt','rgba',
    '-frames:v','1','-f','rawvideo','-'],{maxBuffer:2**21})
  if(rgba.length!==width*height*4)throw Error('Invalid texture size')
  return {width,height,data:deflateSync(rgba,{level:9}).toString('base64')}
}
const skin=region('skins/young_asian_male/young_asian_male',
  'f50016a5507fc687dc8df06599c8ea48de950cd185de33a71cafc1319ddab4d5',
  'crop=444:570:1540:774,transpose=1',570,444)
const iris=region('eyes/materials/brown',
  '4659691c7295ad6206c78b003e5fd0e5f91dcd53032fa914a229bb48cabe424b',
  'crop=584:584:427:14,scale=256:256:flags=area',256,256)
writeFileSync(join(__dirname,'press.json'),JSON.stringify({skin,iris})+'\n')
