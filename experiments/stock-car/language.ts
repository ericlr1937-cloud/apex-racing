import { hasGarage } from './race'
function preferred() {
  if (!hasGarage) return false
  const lang = new URLSearchParams(location.search).get('lang')
  if (lang) return lang === 'en'
  try {
    return localStorage.getItem('apex.lang') === 'en'
  } catch {
    return false
  }
}
export let english = preferred()
export const t = (cn: string, en: string) => (english ? en : cn)
const labels: Record<string, string> = {
  奥斯汀: 'Austin',
  美国: 'United States',
  发卡弯与高速蛇形弯: 'Hairpin and fast esses',
  英特拉格斯: 'Interlagos',
  巴西: 'Brazil',
  反向连续弯: 'Counterclockwise esses',
  墨尔本: 'Melbourne',
  澳大利亚: 'Australia',
  公园高速弯: 'Fast park bends',
  萨基尔: 'Sakhir',
  巴林: 'Bahrain',
  沙漠长直道: 'Desert straights',
  雪邦: 'Sepang',
  马来西亚: 'Malaysia',
  双直道与回头弯: 'Twin straights and hairpins',
  墨西哥城: 'Mexico City',
  墨西哥: 'Mexico',
  长直道与体育场: 'Long straight and stadium',
  印第安纳波利斯: 'Indianapolis',
  'LiDAR · 看台与倾斜弯道': 'LiDAR · Stands & banking',
  风洞测试: 'Wind tunnel',
  扫描实景: '3D survey',
  自动: 'Auto',
  '升挡 E': 'Shift up E',
  '降挡 Q': 'Shift down Q',
  上下拖动换挡: 'Drag up or down to shift',
  '切换手动或自动挡 X': 'Toggle auto or manual X',
  经典车: 'Classic',
  原创越野车: 'Off-road prototype',
  标准: 'Standard',
  高画质: 'High',
  电影: 'Cinema',
  保险杠: 'Bumper',
  车手: 'Cockpit',
  引擎盖: 'Hood',
  回望: 'Rear',
  跟车: 'Chase',
  原型赛车: 'Prototype',
  车库: 'Garage',
  赛道: 'Circuits',
  全景: 'Orbit',
  车头: 'Front',
  车尾: 'Rear',
  轮组: 'Wheels',
  碰撞演示: 'Crash demo',
  开始试驾: 'Drive',
  返回展车: 'Showroom',
  重播: 'Replay',
  暂停: 'Paused',
  自己: 'You',
  上一圈: 'Last lap',
  最快圈: 'Best lap',
  继续驾驶: 'Resume',
  重新开始: 'Restart',
  切换视角: 'Camera',
  画质: 'Graphics',
  赛道天气: 'Weather',
  动态分辨率: 'Dynamic resolution',
  引擎声: 'Engine sound',
  切换全屏: 'Fullscreen',
  操作说明: 'Controls',
  继续: 'Continue',
  油门: 'Throttle',
  刹车: 'Brake',
  '调整了车漆、灯具、缩放、轮组及压缩格式，补建 930 驾驶舱。环境与材质来自 Poly Haven、ambientCG 和 Robert Ramsay（均为 CC0）。使用 Three.js 渲染。':
    'Paint, lights, scale, wheels and compression adapted. Custom 930 cockpit. Environment and materials by Poly Haven, ambientCG and Robert Ramsay (CC0). Rendered with Three.js.',
  '正在准备赛车和赛道…': 'Preparing the car and circuit…',
  完整车模署名: 'Model credits',
  '环境、材质与录音来源': 'Environment, materials and recordings',
  '备选车模 · 尚未装车': 'Model shortlist · Not installed',
  'APEX · 车库与赛道': 'APEX · Garage & circuits',
  十四条赛道的路线取自: 'Fourteen circuits use layout data from ',
  '（LGPL-3.0）和': ' (LGPL-3.0) and ',
  '（ODbL）。平面路线经平滑处理，场馆为近似建模。': ' (ODbL). Smoothed 2D routes with approximate scenery.',
  'W / S 加速和刹车　 A / D 转向　 H 隐藏界面': 'W / S  Accelerate & brake    A / D  Steer    H  Hide HUD',
  'F1 圈速　 F3 相对间隔　 C 视角　 R 重置': 'F1  Laps    F3  Gaps    C  Camera    R  Reset',
  操作说明与署名: 'Controls and credits',
  向左转: 'Steer left',
  向右转: 'Steer right',
  暂停菜单: 'Pause menu',
  '暂停菜单 Esc': 'Pause menu Esc',
  赛道状态: 'Session',
  可拖动视角的三维试车场: '3D showroom and track, drag to rotate',
  开启声音: 'Enable audio',
  关闭声音: 'Mute audio',
  '声音 M': 'Audio M',
  '全屏 F': 'Fullscreen F',
  '切换视角 C': 'Camera C',
  车身涂装: 'Body paint',
  观察角度: 'Camera angle',
  车辆仪表: 'Instruments',
  '车号位置，箭头为自己，圆点为对手': 'Your car is the arrow. Rival is the dot.',
  切换相对间隔或圈速: 'Toggle timing and gaps',
  'F1 圈速 · F3 相对间隔 · 点击切页': 'F1 Laps · F3 Gaps · Click to switch',
  '循环切换标准、高画质和电影': 'Cycle standard, high and cinema',
  关闭选择: 'Close picker',
  车库与赛道: 'Garage and circuits',
  随机选车: 'Random car',
  取消: 'Cancel',
  上海国际赛车场: 'Shanghai International Circuit',
  中国: 'China',
  螺旋弯与长直道: 'Spiral turns and long straights',
  海湾大道: 'Harbour Drive',
  滨水直道与城市街区: 'Waterfront straight and downtown blocks',
  蒙扎: 'Monza',
  意大利: 'Italy',
  林间极速直道: 'High-speed forest straights',
  银石: 'Silverstone',
  英国: 'United Kingdom',
  高速连续变向: 'Fast changes of direction',
  斯帕: 'Spa-Francorchamps',
  比利时: 'Belgium',
  森林长弯: 'Sweeping forest turns',
  加泰罗尼亚: 'Catalunya',
  西班牙: 'Spain',
  长弧与连续慢弯: 'Long sweepers and tight turns',
  红牛环: 'Red Bull Ring',
  奥地利: 'Austria',
  山谷重刹弯: 'Valley hairpins',
  霍根海姆: 'Hockenheim',
  德国: 'Germany',
  发卡弯与体育场: 'Hairpin and stadium',
  椭圆试车场: 'Test Oval',
  虚拟: 'Fictional',
  倾斜弯道: 'Banked corners',
}
export const tr = (cn: string) => (english ? (labels[cn] ?? cn) : cn)
const instructions = [
  'Drag to orbit. Scroll or pinch to zoom. A / D steer. H hides the interface. B changes the location. Choose Livery, then Paint. J starts Director. Click or press Esc to exit. K starts or saves a recording. Shift + K records one take. Turn sound on with M first for game audio. Shift + J exports at 24 fps with the Last Light score. Keep this tab visible. Esc cancels.',
  'Drive with W / S and A / D, the arrow keys or touch controls. C cycles cameras. R resets and Esc pauses. Press F1 for laps or F3 for gaps. Tap the timing panel to switch.',
  'G opens the garage. T selects a circuit. V opens the wind tunnel. L opens the Indianapolis LiDAR survey. Drag the shifter or press E to shift up and Q to shift down. X toggles automatic shifting. In closed cockpits, [ and ] change field of view, Page Up / Down adjusts seat height. Timing starts at the line. Hold W for assists on 15 circuits. Brake manually on the Test Oval.',
  'Press B or use the pause menu to cycle through sunset, clear skies, overcast and rain. On Harbour Drive, choose Dynamic after Rain for a one-minute weather cycle. Change graphics quality in the pause menu. Dynamic resolution adjusts rendering load while preserving timing.',
  'Crash demo merges two cars into one corner. Watch the impact in slow motion and choose Replay to run it again.',
]
export function bindLanguage() {
  const apply: (() => void)[] = []
  document.querySelectorAll('#help > p').forEach((p, i) => {
    if (!instructions[i]) return
    const cn = p.textContent!
    apply.push(() => {
      p.textContent = t(cn, instructions[i])
    })
  })
  for (const root of document.querySelectorAll('.hud, #help, #pit, #picker, #loader, #screen')) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const target = node,
        cn = node.textContent!.trim()
      if (labels[cn])
        apply.push(() => {
          target.textContent = tr(cn)
        })
    }
    for (const target of [root, ...root.querySelectorAll('[title],[aria-label]')]) {
      for (const key of ['aria-label', 'title']) {
        const cn = target.getAttribute(key)
        if (cn && labels[cn] && !(target.id === 'sound' && key === 'aria-label'))
          apply.push(() => target.setAttribute(key, tr(cn)))
      }
    }
  }
  function render() {
    document.documentElement.lang = t('zh-CN', 'en')
    apply.forEach((f) => f())
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-language]')) {
      btn.textContent = t('EN', '中文')
      btn.setAttribute('aria-label', t('Switch to English', '切换到中文'))
      btn.onclick = () => {
        english = !english
        render()
        window.dispatchEvent(new Event('apex-language'))
      }
    }
  }
  render()
}
if (hasGarage) bindLanguage()
