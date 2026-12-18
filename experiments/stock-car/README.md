# APEX 车库 · 源码

## 第三十三版 ·《骤雨》声场与微距 · 2026 年 12 月 16 日

本机审阅文件位于 `output/stock-car/`。APEX-Crosswind-Resonance.mp4 是 89 秒正片，默认弦乐与钢琴，第二轨电子。APEX-Harbour-Resonance.mp4 截取 19.5 至 69.5 秒，保留第一轨。[同一时刻的画面对照](../../output/stock-car/APEX-Harbour-Resonance.jpg)左侧为第三十二版，右侧为本版。保留原有时间线，重拍 coast31、sprint31、rain31、alpine 和 crest，其他画面沿用 Review 版。两轨都重新混音，来源见[录音说明](recordings/crosswind.md)和[模型与环境素材声明](../../output/stock-car/模型与环境素材声明.md)。

- 20.5 秒从 458 灯组拉开。24.5 秒后海湾街区增加柱廊、商铺和滨水座席。两车各自采集另一辆车的反光，商铺玻璃使用近似街景投影。
- 34.29 至 36 秒推向 M4 右后轮。卡钳固定在车身，轮辐与刹车盘随车轮转动。特写采用每帧 42 次时间采样。接地胎形和排水是局部视觉模拟，不改变驾驶物理。
- 48 至 69.5 秒补充程序化山脊、岩层、积雪与林线。保留原道路和驾驶轨迹。
- 试玩按 M 开声，P 暂停，C 切视角。车型、转速、油门、升挡、对手位置、路面湿度和看台距离共同影响声场。引擎由程序合成，未经实车标定。用本目录的 `node drive-sound-check.mjs --listen` 可复现 APEX-Engine-Compare.m4a。依次为 911 Turbo、M4 CSL、458 Italia、F26，每车 5 秒，使用同一条转速曲线。

在根目录运行 `npm run typecheck`、`npm test`、`npm run build`、`npm run test:city -- --weather`。本目录的 `node m4-check.mjs`、`node rally-check.mjs` 与 Web Audio 检查通过。M1 Pro、Chrome、1600 × 900 高画质下，M4 海湾雨天开声试跑和 930 离线海湾各采样 210 个动画回调间隔，第 95 百分位均为 16.7 毫秒。仅为本机短时采样。1080p 正片逐帧解码核对 2,136 帧和 14 章，两轨均为 48 kHz 立体声，综合响度分别为 −13.6 和 −13.8 LUFS，真峰值均为 −2.1 dBTP。

## 第三十二版 ·《骤雨》精修 · 2026 年 12 月 16 日

本机审阅文件保存在 `output/stock-car/`。APEX-Quays-Corner.mp4 用同一套新版环境，在海湾大道第一个弯以 120 km/h 沿中线行进，上方为原采样，下方为新采样。固定保险杠机位，8 秒，60 fps，无声。该对照按固定步长录制，不能用来衡量设备的实时帧率。

[同机位对照图](../../output/stock-car/APEX-Harbour-Detail.jpg) 左旧右新。APEX-Harbour-Detail.mp4 截取第 19 至 44.5 秒。APEX-Crosswind-Detail.mp4 为 89 秒全片，沿用上一版剪辑，重拍 coast31、sprint31、rain31、alpine、crest 五段，其他画面取自上版审阅文件。1080p、24 fps，解码核对 2,136 帧，保留 14 章、原始署名和两条相同的音频码流。完整重拍方式见下一节。

- 海湾采用按控制点间距细分的曲线。驾驶时显示两次物理计算之间的车身、车轮和机位姿态，画面延后一个物理步长，约 8.3 毫秒。固定机位不随转向输入摇动。山路仅抑制拍摄机位的高频颠簸。
- M4 修正镜像轮组的三角面方向和轮心。四轮共用一张橡胶纹理。海湾使用车道磨痕、沥青补丁、磨损标线与排水设施，柱廊补足灯具和路肩细节。雨街修复路基遮住倒影的问题，积水和石板的反光分开处理。
- 在项目根目录运行 `npm run typecheck`、`npm test`、`npm run build` 和 `npm run test:city -- --lap`。模型验证在本目录执行 `node m4-check.mjs` 和 `node rally-check.mjs`。M4 需要已下载的 car.glb。海湾 930 离线版辅助驾驶一圈 66.038 秒，无碰撞。本机 M1 Pro、Chrome、1600 × 900 高画质下，短时采样 210 个动画回调间隔，第 95 百分位为 16.7 毫秒。

## 第三十一版 ·《骤雨》· 2026 年 12 月 16 日

[36 镜分镜](../../output/stock-car/APEX-Crosswind.jpg) · [新镜头时间表](crosswind.json) · [摄影机](chasing-light.ts) · [车与雨](crosswind.ts) · [声音](grand-tour.py) · [素材声明](../../output/stock-car/模型与环境素材声明.md)

沿用《远行》的发车、老街、山地和冲线段。红色 911 出镜从 33.75 秒减至 10.75 秒。片长仍是 89 秒，其中 20.5 至 43.5 秒全部重新拍摄。蓝车超越后通过剪辑进入雨街，海湾试驾另有连续天气变化。所有分段共用 24 fps 时间基准。

| 时间 | 机位和声音 |
| --- | --- |
| 20.5 秒 | 从 911 的圆灯切到黄色 458 的前灯，沿右前轮拉开。八缸合成声提前进入 |
| 24.5 秒 | 从海面斜俯拍，蓝色 M4 在另一条车道追近 |
| 26.375 秒 | 镜头固定在观众一侧，转动跟拍。两车按各自到达时间改变声像与音高 |
| 28.375 秒 | 切到 458 车侧，看 M4 超过自己，再从上方跟向 M4 |
| 31.5 秒 | M4 保持构图切入雨街，接后轮扬水、迎面、屋顶俯视和街边雨棚下的镜头 |
| 43.5 秒 | 短暂回到老街的 911，随后进入山路 |

在本目录执行以下命令，所需环境见《回环》。已有《远行》分段时，可以复用未变更的八段，只拍 coast31、sprint31 和 rain31。拍摄需要 assets/downloads 下的 ferrari.glb、car.glb 及既有环境贴图。

```sh
CROSSCUT_DIR=/tmp/apex31-rain node crosscut.cjs render wind
python3 grand-tour.py /tmp/apex31-rain ../../output/stock-car/APEX-Crosswind.mp4 --crosswind
```

本机生成 APEX-Crosswind.mp4（1080p 弦乐）、APEX-Crosswind-Night-720p.mp4（电子配乐）和 APEX-Crosswind-Review.mp4（1080p 双音轨、14 章）。本次另截取 19 至 44.5 秒作为 APEX-Harbour-Pass.mp4。两份单轨版逐帧解码各 2,136 帧，时间戳连续，灰度缩图未见相邻重复帧。审阅版的画面和两条音轨分别与独立版核对过码流哈希。

海湾驾驶和影片共用店面、道路、海堤、码头水纹和路旁观众。建筑使用单张图集和视差模拟橱窗纵深。海面使用分层法线和环境反射。巴黎风格街道仍是拍摄布景。海湾动态天气从晴天经过起云、雨落、雨停到路面变干，按 B 可切回固定模式。天气改变视觉与雨刮状态，未调整轮胎抓地力。

使用项目根目录的 `npm run test:city -- --weather` 核对离线版，`npm test` 覆盖天气曲线、切换赛道和时间跳转。本机 M1 Pro、Chrome、1600 × 900、高画质下，M4 雨天与 458 转阴各采 210 次动画帧回调，95 分位间隔分别为 16.8 与 16.7 毫秒。并行渲染影片时另一次试跑曾出现 66.7 毫秒峰值。短时采样无法代表全圈、所有机型或 GPU 单帧耗时。

## 第三十版 ·《远行》· 2026 年 12 月 16 日

[35 镜分镜](../../output/stock-car/APEX-Grand-Tour.jpg) · [新增镜头](grand-tour.json) · [全片顺序及混音](grand-tour.py) · [素材声明](../../output/stock-car/模型与环境素材声明.md)

本机成片共 89 秒。放映版 APEX-Grand-Tour.mp4 为 1080p 弦乐与钢琴配乐，APEX-Grand-Tour-Night-720p.mp4 为 720p 电子配乐。APEX-Grand-Tour-Review.mp4 在同一条 1080p 画面上保留两条音轨，支持分章的播放器可直接跳转至以下镜头。

| 时间 | 镜头 |
| --- | --- |
| 0 至 14.25 秒 | 上海发车，20 辆车错位排列，81 号头盔特写切向发车灯 |
| 14.25 至 31.5 秒 | 从前轮进入老街，红色 911 经过柱廊和海湾 |
| 31.5 至 43.5 秒 | 巴黎风格街景，沿街跟车、贴近后轮、迎面倒退、俯拍和路旁掠过 |
| 43.5 至 55.5 秒 | 穿出拱门后俯拍车顶，切至山路四驱车 |
| 55.5 至 62.5 秒 | 连续 7 秒从右后方斜向拉开，相对车辆的镜头高度从 5.4 米升至 48.4 米 |
| 62.5 至 69.5 秒 | 车顶机位追向山脊，夕阳盖满画面 |
| 69.5 至 89 秒 | 从阳光里回到上海，两车入弯、16 号头盔特写、维修区前冲线 |

巴黎街景参考圣多米尼克街远望铁塔的构图，楼距和塔身尺度为镜头调整。人行横道画入石板路材质，随车的阴影和反射能跨过标线。新增布景和头盔用于离线拍摄，车库驾驶地图不变。近景方程式赛车按车队及车号区分头盔，远景沿用合批模型。911 和山路四驱车也有单独配色。

在本目录运行下列命令。拍摄环境同下文《回环》。重新拍摄单个场景可把 `tour` 换为 `paris` 或 `alpine` 等段名。保留临时目录中的分段和两份 WAV 后，混音未变时可在最后一条命令加 `--reuse-audio`。

```sh
node chasing-light-cues.mjs
node rally-check.mjs
CROSSCUT_DIR=/tmp/apex30-grande node crosscut.cjs render tour
python3 grand-tour.py /tmp/apex30-grande ../../output/stock-car/APEX-Grand-Tour.mp4
```

[山路检查](rally-check.mjs)使用片中四驱车及实际路面，每秒取 48 个姿态，并加密检查换镜附近的路段。1,090 个姿态内，胎面压入碎石 0.71 至 3.34 毫米，底部最小离地 220.6 毫米，轮胎和轮拱最小间隙 31.75 毫米。轮毂、螺栓和刹车件按各自所在车轮的外包圆柱单独检查。结果只覆盖所测行车路线及部件。

终审后重拍了巴黎段，逐帧解码两份单音轨成片。各 2,136 帧，24 fps，时间戳连续，无相邻重复帧，仅片尾淡至黑场。审阅版含 13 章，画面与放映版、两条音轨与各自的独立版逐一核对过码流哈希。无人机拉远章节单独覆盖 55.5 至 62.5 秒。成片留在本机，分镜和生成脚本随源码保存。

## 第二十九版 ·《逐光》· 2026 年 12 月 15 日

[分镜](../../output/stock-car/APEX-Chasing-Light.jpg) · [剪辑表](chasing-light.json) · [素材声明](../../output/stock-car/模型与环境素材声明.md)

片长 72 秒，分 10 段拍摄，共 30 个镜头。上海站布置 20 辆车和 10 组配色，发车时让两列赛车分别保持车距。开场切到第三辆车的车载机位，入弯时换到第四辆车，看前车排队进入弯心。领跑车和 16 号车的攻防按镜头编排，回放里的计时数据只用于起步参考。

| 时间 | 镜头 |
| --- | --- |
| 0 至 14.25 秒 | 掠过维修区天桥，切头盔、发车灯和车阵，贴近迈凯伦前轮 |
| 14.25 至 36 秒 | 立柱扫过车轮切入老街，沿 911 头灯切到临海柱廊，经过海湾大道后回到拱门下 |
| 36 至 52.5 秒 | 俯视车顶切入山道，跟到四驱车后轮，再越过山脊推向夕阳 |
| 52.5 至 72 秒 | 从夕阳中回到直道，两车并排，车群减速过一号弯，最后在亮灯的维修区前冲刺 |

在本目录运行以下命令。环境与下方《回环》相同。前两条分别检查车距和输出试拍画面，后两条生成正式成片。用独立的临时目录保存分段，重新拍摄单段可将 `render chasing` 换成 `render grid` 等剪辑表中的段名。

```sh
node chasing-light-cues.mjs
CROSSCUT_DIR=/tmp/apex29-lastlight node crosscut.cjs proof chasing
CROSSCUT_DIR=/tmp/apex29-lastlight node crosscut.cjs render chasing
python3 chasing-light.py /tmp/apex29-lastlight ../../output/stock-car/APEX-Chasing-Light.mp4
```

[车阵检查与引擎控制](chasing-light-cues.mjs)每秒从[拍摄轨迹](chasing-light-race.ts)取样 96 次。用沿车头方向的 6 米 × 2.2 米矩形检查所有车对，三段共检查 615,600 次，未检出相交。[混音](chasing-light.py)用前六辆车的速度生成转速、升降挡和声像变化，叠入现场录音。光线和额外布景只用于离线拍摄。

本机已逐帧解码 1080p 和 720p 两版。各 1,728 帧，24 fps，BT.709，音轨为 48 kHz 双声道 AAC。时间戳连续，无相邻重复帧，最后一帧按设计淡至黑场。视频保留在本机，仓库只收录代码和分镜。

## 第二十八版 ·《穿光》· 2026 年 12 月 15 日

[转场六帧](../../output/stock-car/APEX-Through-the-Sun.jpg) · [素材声明](../../output/stock-car/模型与环境素材声明.md)

《穿光》沿用《回环》前两次转场。3.75 秒从迈凯伦前轮进入窄巷，10.5 秒俯拍 911 车顶切到山路。随后镜头越过四驱车，向夕阳推近，在第 15 秒从同一轮太阳拉开，追上上海主直道的迈凯伦。最后升到赛道上方。

[镜头轨迹](relay.ts)与[夕阳渲染](sunset.ts)让两地的太阳在切点沿同一方向移动。天空、车身反射和眩光共用环境贴图中的太阳方位，山脊和看台可以挡住光源。为让观众看清入光和出光的过程，画面中放大了日轮。[混音](relay-film.py)在切点前两帧收弱引擎声，出光时让换挡声与低鼓同时落下。

沿用下方《回环》的拍摄环境。在本目录执行后两条命令即可重建成片。第一条用于预览关键帧。

```sh
CROSSCUT_DIR=/tmp/apex28-sun node crosscut.cjs proof sunset
CROSSCUT_DIR=/tmp/apex28-sun node crosscut.cjs render sunset
python3 relay-film.py /tmp/apex28-sun ../../output/stock-car/APEX-Through-the-Sun.mp4 --sunset
```

本机已逐帧解码 20 秒成片（1920×1080、24 fps、BT.709、48 kHz 双声道 AAC）。480 帧中未检出全黑、全白或相邻重复帧。用原始分段重建的《回环》与原成片哈希一致。新镜头仅用于离线拍摄，实时驾驶不加载这套效果。

剪辑参考包括[红牛《One Shot》飞手访谈](https://www.redbull.com/us-en/one-shot-with-johnny-schaer)中的跟拍路线设计、[红牛澳洲公路片](https://www.redbull.com/int-en/daniel-ricciardo-red-bull-racing-road-trips-australia)中不同赛车在同一路线相遇的安排，以及[保时捷《Drive2Extremes》拍摄手记](https://newsroom.porsche.com/christophorus/en/2021/399/drive-2-extremes-taycan-cross-turismo-johnny-fpv.html)中用相同路线衔接雪地与沙漠的做法。成片没有使用这些影片的画面或声音。

## 第二十七版 ·《回环》· 2026 年 12 月 15 日

[全片分镜](../../output/stock-car/APEX-Full-Circle.jpg) · [代码与协作](../../README.md) · [素材声明](../../output/stock-car/模型与环境素材声明.md)

《回环》保留《入巷》的原始拍摄参数供单独重建。新剪辑由四段运动摄影组成。3.75 秒时，镜头到前轮的距离从轮胎半径的 3.56 倍缩到 1.6 倍，借立柱从迈凯伦切到 911。10.50 秒时，俯拍对齐车顶和行进方向，从老街切到山路。15 秒时，越野车后轮切回迈凯伦后轮。镜头最后越过尾翼，升至主直道上方。小巷与山路仅供拍摄，实时驾驶保持原有地图。

先在仓库根目录执行 `npm ci`。拍摄需要本机 Chrome、WebGL 2、FFmpeg、ffprobe、Python 3.10 或更高版本和 NumPy。在本目录运行下面的命令，拍摄素材由本地浏览器直接读取。第一条只看关键帧时可以跳过后两条。完整渲染需要额外的磁盘空间，重复运行会替换同名输出。

```sh
CROSSCUT_DIR=/tmp/apex27-passage node crosscut.cjs proof passage
CROSSCUT_DIR=/tmp/apex27-passage node crosscut.cjs render passage
python3 relay-film.py /tmp/apex27-passage ../../output/stock-car/APEX-Full-Circle.mp4 --passage
```

[镜头轨迹](relay.ts)在正俯视前把画面上方向平滑转向车辆前方，避免镜头翻转。越野车后轮增加轮缘、螺栓与刹车盘细节，卡钳固定在轮架上。[声音](relay-film.py)在两次新切点之前引入碎石声和赛道引擎声。成片为 20 秒 1920×1080、24 fps、BT.709、48 kHz 双声道 AAC。本机完成全部 480 帧的解码，未检出全黑帧或相邻重复帧。仓库提供分镜和重建脚本，成片留在本机。

## 第二十六版 ·《入巷》· 2026 年 12 月 15 日

[九格分镜](../../output/stock-car/APEX-Into-the-Lane.jpg) · [换车前后四帧](../../output/stock-car/APEX-Into-the-Lane-Cut.jpg) · [本机成片](../../output/stock-car/APEX-Into-the-Lane.mp4)

镜头从上海站主直道追到迈凯伦右前轮。第 3.75 秒，一根立柱擦过镜头，画面在第 89 和 90 帧之间切到红色 911 的右前轮（从第 0 帧起算）。[两段摄影机轨迹](relay.ts)将轮心对在画面中央，按轮胎半径调整拍摄距离，切点两侧轮速都设为每秒 20 弧度。镜头拉开，911 在湿石路上掠过机位，穿过拱门。[这条小巷](relay-alley.ts)是虚构片场，目前只用于离线拍摄。驾驶地图与实时回放保持第二十五版。

[声音与合成](relay-film.py)在第 3.16 秒开始引入 911 的合成引擎声和墙面回声，保留赛道引擎声到第 4.22 秒。开头混入 rfhache 的 2007 年巴西站录音。成片元数据包含模型和录音的作者、来源及加工说明，另见[素材声明](../../output/stock-car/模型与环境素材声明.md)。

在仓库根目录运行过 `npm ci` 后，在本目录执行以下两条命令。需 Chrome、FFmpeg、ffprobe、Python 3.10 或更高版本及 NumPy。拍摄脚本直接读取本仓库的素材，无需另开预览服务。可把第一条的 `render` 换成 `proof`，只出关键帧供检查。

```sh
CROSSCUT_DIR=/tmp/apex26-relay node crosscut.cjs render relay
python3 relay-film.py /tmp/apex26-relay ../../output/stock-car/APEX-Into-the-Lane.mp4
```

本机完成全片解码并检查切点。成片为 12 秒、1920×1080、24 fps、BT.709 和 48 kHz 双声道 AAC。288 帧中未检出黑帧或连续重复帧。类型检查、驾驶和车库测试、路线与比赛计时测试及原有城市、山路的关键帧渲染通过。

## 第二十五版 · 海湾大道与《三条路》 · 2026 年 12 月 15 日

[独立仓库](https://github.com/ericlr1937-cloud/apex-racing) · [911 近景对照，左旧右新](../../output/stock-car/APEX-911-Finish-compare.jpg) · [海湾大道沿途截图](../../output/stock-car/APEX-Harbour-Lap.jpg)

独立仓库保留本目录的相对路径、运行素材、测试用原始车模和署名，使用自己的依赖锁。在仓库根目录依次运行 `npm ci`、`npm run build`、`npm run preview`。交付时两份目录构建的网页和离线单文件逐字节一致，后续编辑不会自动同步。

[红色 911 跟车](http://127.0.0.1:18727/APEX.html?car=930&track=quays&drive=1&view=chase&weather=sunset&paint=%23B71213&livery=plain&quality=high&adaptive=on&lang=zh&edition=25) · [驾驶舱](http://127.0.0.1:18727/APEX.html?car=930&track=quays&cockpit=1&weather=sunset&paint=%23B71213&livery=plain&quality=high&adaptive=on&lang=zh&edition=25) · [18 秒平行剪辑](../../output/stock-car/APEX-Three-Lines.mp4) · [九格分镜](../../output/stock-car/APEX-Three-Lines.jpg) · [素材声明](../../output/stock-car/模型与环境素材声明.md)

海湾大道沿岸布置观景轮与游艇，朝内一侧由骑楼、商铺和高楼围合。构图可对照 [F1 新加坡站的街区与天际线](https://www.formula1.com/en/latest/article/lights-skyscrapers-and-midnight-magic-the-ultimate-fan-guide-to-singapore.2uxSgT4DurbA3306cddca8)。[路线](../../output/stock-car/assets/routes/Quays.csv)和[建筑](quays.ts)为独立设计，全长 2,981.32 米，路面宽 15 米，平面闭环。沿街立面复用[图集](quays-atlas.ts)，树木、路灯和招牌分街区批量绘制。加载此地图只读树冠，不额外加载上海的横梁和幕墙纹理。未采用城市扫描数据。

[911 近景材质](classic-finish.ts)在原有车身和轮组上增加灯罩竖棱、轮圈加工纹和胎侧反射，车库、驾驶与城市镜头共用，未更换车模。车库内按 T 选择海湾大道，按住 W 使用辅助驾驶，C 换机位，H 隐藏界面。用 `node harbour-test.cjs` 检查上海和海湾大道来回切换、911 车库、驾驶舱及跟车视角。加 `--offline` 使用断网单文件，加 `--lap` 检查英文界面并跑完整计时圈。模拟测试覆盖 16 辆车 × 16 张地图，另测路线数据完整性和上海站计时。

《三条路》由 11 个镜头组成。[城市和山路](crosscut.ts)是单独为拍摄布置的场景，山路暂未开放驾驶。开头三段先分别交代地点，第 6 秒把镜头推向 911 前轮，第 6.75 和 7.50 秒接到方程式和四驱车的轮毂，利用轮心位置和运动完成[匹配剪辑](https://www.adobe.com/creativecloud/video/post-production/cuts-in-film/match-cut.html)。[剪辑和混音](parallel-film.py)使用独立合成的音乐、发动机及路面声，输出 1,920 × 1,080、24 fps、432 帧，BT.709、48 kHz 双声道 AAC。两部 MP4 均已完整解码检查。制作时运行本机预览服务，在本目录执行以下命令。需要 Chrome、Playwright、FFmpeg、Python 3 和 NumPy。MP4 和对照图保存在演示机，仓库不提交视频成片。

```sh
QUALITY=cinema WEATHER=sunset APEX_SHOTS=/tmp/apex-film node replay-test.cjs --film --export
CROSSCUT_DIR=/tmp/apex-rushes node crosscut.cjs render
python3 parallel-film.py /tmp/apex-rushes /tmp/apex-film/shanghai.mp4 /tmp/APEX-Three-Lines.mp4
```

**海湾大道实测**　英文跟车视角按住 W，911 第一个完整计时圈为 01:07.892，无接触。此前网页与离线起步均出现过长帧。把车道线写入已有沥青磨损纹理，移除整段透明路面后，1600 × 900 跟车视角中纹理和缓冲区估算从 135.01 降到 132.20 MiB。Apple M1 Pro、Chrome、ANGLE Metal、高画质、动态分辨率下，两个版本分别在新页面和再次加载时各采 360 个动画回调间隔，车速超过 25 km/h 后起测。四轮第 95 百分位为 16.7 至 16.8 毫秒，未见超过 40 毫秒的间隔。不能排除系统负载变化，未验证手机和长时间运行。

## 第二十四版 · 上海站的发车灯和看台 · 2026 年 12 月 15 日

[48 秒成片](../../output/stock-car/APEX-Shanghai-Grandstand.mp4) · [左旧右新对照](../../output/stock-car/APEX-Shanghai-Grandstand-compare.jpg) · [实时观看](http://127.0.0.1:18727/APEX.html?replay=film25&quality=high&adaptive=on&lang=zh&weather=sunset&edition=25)

参照[发车灯实拍](https://www.kymillman.com/blog/the-secret-button-that-starts-every-f1-race/)和[上海主直道照片](https://www.alpinef1.com/news/race-preview-chinese-gp)，[灯组](shanghai-signals.ts)改成五列独立模组，近处有 20 个灯筒、遮光罩和支架，远处简化。保留第 16 秒熄灯，11 至 14.5 秒改用斜侧特写。[发车台与维修楼](shanghai.ts)增补了桁架、楼梯、裁判、玻璃和屋顶席位。[观众](shanghai-public.ts)近处使用简化的三维人体，表情与衣着以小面积色块表现，远处合并为看台贴图。未复原具体观众和建筑实测尺寸。

[树冠烘焙](bake-park.py)采用 Poly Haven 的 Tree Small 02、Island Tree 02、Shrub 03。使用各自 1K glTF 和依赖，存成 `<素材目录>/<物种 ID>/<物种 ID>.gltf`，透明蒙版命名为同目录的 `alpha.jpg`。在 Blender 4.5 中运行 `blender -b --python bake-park.py -- <素材目录>`，将 broadleaf、island、hedge、canopy 四张透明图按此顺序各缩为 512 × 512，排为两列两行，以 `cwebp -q 86 -m 5 -alpha_q 90` 编码为 Shanghai-park.webp。[渲染层](shanghai-park.ts)用交叠侧面和弧顶改善俯拍。横梁用 Galvanized Sheet Metal，楼面用 ambientCG Facade 021 A。作者与链接由 [sources.mjs](sources.mjs) 生成。

在 Apple M1 Pro、Chrome、ANGLE Metal、夕阳、高画质、1920 × 1080 初始画面开启动态分辨率，上海回放 2,789 个动画回调间隔的第 95 百分位为 16.7 毫秒，未见超过 40 毫秒的间隔。独立固定分辨率采样中，纹理和缓冲区估算合计从 197.80 增至 202.68 MiB。这些数字不含驱动及完整显存分配。网页和离线版上海短片在 59 个时间点缩至 160 × 90 比较，平均 RGB 差为 0。未在手机实机测帧率。


## 第二十三版 · 上海站《熄灯之后》 · 2026 年 12 月 15 日

[48 秒成片](../../output/stock-car/APEX-Shanghai-Lights-Out.mp4) · [同时间点对照，左旧右新](../../output/stock-car/APEX-Shanghai-Lights-Out-compare.jpg) · [六张截帧](../../output/stock-car/APEX-Shanghai-Lights-Out.jpg) · [实时短片](http://127.0.0.1:18727/APEX.html?replay=film25&quality=high&adaptive=on&lang=zh&weather=sunset&edition=23) · [单听车阵](http://127.0.0.1:18727/APEX.html?replay=shanghai25&launch=1&quality=high&adaptive=on&lang=zh&weather=sunset&edition=23) · [素材与许可](../../output/stock-car/模型与环境素材声明.md)

两名独立 AI 评审看了旧版的匿名抽帧并听了分段音轨。两人都提到 16 号追到 1 号身旁时，轮胎特写打断了超车。第三名评审看了初剪，仍难区分两台橙车，也没看清谁赢。终剪保留了 4 号车鼻的识别镜头和出弯后的前三名，81 号过线后才在维修区墙上亮出名次与车号。评审针对抽样片段，终剪的观感待 Eric 判断。

- **发车**　参考 [Skywalker Sound 的《F1》声音制作访谈](https://www.skysound.com/news/precision-power-and-personality-skywalker-sound-helps-bring-formula-1-to-the-big-screen/)，让油门、换挡和收油跟着车走，高空镜头降低近场声。[实时声场](grid-audio.ts)与[离线配乐](replay-score.mjs)共用[发车与引擎逻辑](launch.ts)。14.50–17 秒在同一镜头内看完亮灯、熄灯和起步。成片第 384 帧（从 0 起算）红灯熄灭，时间为 16.000 秒。熄灯后音轨首次有 10 毫秒的均方根电平超过 −19 dBFS 在 16.16 秒，首车设定起步时间为 16.156 秒。声轨混合 2007 年巴西站现场录音与合成引擎声。
- **过弯与剪辑**　参考 [F1 上海赛道驾驶指南](https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-shanghai-international.1b0f0ghbsPMRsHJoHTt6eB)，[调整车阵走线](replay-timing.ts)，减小并排时突然横移，车身随减速和转弯轻微俯仰、侧倾。26 秒拉开视野交代收紧的右弯。32–40.50 秒保留 16 号追赶、并排和领先的全过程，再用硬胎特写跳至最后一圈。之前的[剪辑](replay-shots.ts)始终沿用连续比赛时间。42 秒冲线。分段之间的路线、反应与超车过程为演绎，未使用逐车实测遥测。
- **环境与摄影**　参照[上海站航拍](https://www.smg.cn/review/202503/0166274.html)，[内场](shanghai.ts)补了草地字样、两组看台、棚顶、灯杆、服务路和林带，[一号弯外侧](track.ts)增加分段防护垫、接缝与砂石过渡。布置按取景调整，远景树木与人群仍用了简化面片。参考[摄影师 Claudio Miranda 的访谈](https://www.thewrap.com/f1-cinematographer-claudio-miranda-interview/)平衡运动模糊与车号可读性，[导出](export.ts)提高快门时间内的采样数，实时播放不增加这项开销。

**复做与检查**　在本目录用 `python3 grid-score.py ../../output/stock-car/assets/shanghai-racing.aac` 再用 `node build.mjs --garage` 生成音轨与页面。需 NumPy、FFmpeg、Node 和项目依赖。保留旧版 MP4，所有历史实时链接都会使用当前构建。预览服务仅绑定本机 18727 端口，可用 `lsof -nP -iTCP:18727 -sTCP:LISTEN` 核对进程，在启动它的终端按 Ctrl+C 关闭。

严格类型检查、驾驶碰撞、车库、[整场计时](replay-timing-test.mjs)、[实时发车与有声录制](replay-launch-test.cjs)、[近景降级](replay-portrait-test.cjs)与[离线回放及导出](replay-test.cjs)通过。浏览器服务与离线页面的 59 张 160×90 抽帧一致。成片为 1920×1080、24 fps、1,152 帧、48 kHz 双声道 AAC，已完整解码。Apple M1 Pro 上 Chrome 使用 Metal、1080p、日落、高画质起步并开启自适应，2,794 次动画回调间隔的第 95 百分位为 16.8 毫秒，无间隔超过 40 毫秒。该值反映本机浏览器调度，尚未实测其他显卡和手机。

## 第二十二版 · 上海站 81 号特写与赛道比例 · 2026 年 12 月 15 日

[实时短片](http://127.0.0.1:18727/APEX.html?replay=film25&quality=high&adaptive=on&lang=zh&weather=sunset&edition=22) · [第 28 圈车载](http://127.0.0.1:18727/APEX.html?replay=shanghai25&camera=onboard&lap=28&quality=high&adaptive=on&lang=zh&weather=sunset&edition=22) · [48 秒短片](../../output/stock-car/APEX-Shanghai-MCL39.mp4) · [车载实录](../../output/stock-car/APEX-Shanghai-Onboard-81.mp4) · [同机位对比，左为 F26](../../output/stock-car/APEX-Shanghai-MCL39-compare.jpg) · [素材与许可](../../output/stock-car/模型与环境素材声明.md)

第二十一版的候选车中，已核对 [shunqi 的 MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34) 与[公开副本](https://huggingface.co/Kishorer75/f1-garage-madring/blob/main/f1_2025_mclaren_mcl39.glb)的模型标识、作者及 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 信息。作者的概念底盘参考迈凯伦实车涂装。模型署名与改编说明写入 GLB、演示内的素材页和 MP4。

[打包脚本](pack-mcl39.mjs)简化轮心等细小网格，重建转向和滚动轴，调整胎侧字样方向，加入项目自制车手，重打包后共 300,652 个三角面，文件 3.84 MiB。常规构建直接用成品。复做时需 Node、项目依赖及 FFmpeg，在本目录执行 `node pack-mcl39.mjs /path/to/f1_2025_mclaren_mcl39.glb` 再运行 `node build.mjs --garage`。输入文件 SHA-256 为 `51485dc78941018ff6ee9211aed3e609a70513615c12762835d43271e81abf19`。

[回放车队](replay-cars.ts)仅为 81 号维护一台高精度车。指定特写或车载镜头对准它且距离小于 10 米时才替换 F26。切远时摘除近景车，保留资源以便再次切近。标准画质、粗指针设备、纹理上限低于 8,192、模型请求失败或链接加 `&portrait=off` 时沿用原车。独立车库和其他 19 台参赛车未更换模型。

[近景材质](mclaren.ts)在翼片与悬挂增加随观察距离过滤的碳纤维斜纹，连杆端部加金属套筒。橡胶磨光、擦痕和胎肩颗粒随换胎后里程变化。悬挂受力、胎温和真实胎耗未模拟。第 7 至 12 秒看发车前的中性胎和前悬挂，第 36 秒看第 52 圈的硬胎。第 28 圈实录由浏览器直接录制，含引擎声，时长 99.53 秒，1080p 共 2,986 帧。

[上海线路](shanghai-profile.ts)按[赛道资料](../../output/stock-car/assets/routes/README.md)校准，单圈 5,451 米，按 1 米间隔取点连直线复算约 5,450.94 米。保留约 7.4 米高差，弯道铺设分段路肩、绿带和蓝线，放宽缓冲区并按护栏边界避让树木。分段计时、赛车纵向姿态、镜头和场景使用相同路线。未经激光扫描，沿程坡度、横坡与建筑尺寸仍有误差。

**第 7 秒切镜复查**　初次只预编译材质、上传纹理时，两次播放分别录到 83.4 和 100 毫秒的长帧。第二次出现在进度条约 7.12 秒。相同时间段关掉近景车，最长为 16.8 毫秒。现已在加载画面后实际画一帧包含整车的镜头，再绘制开场。预绘帧不更新声音、进度条或录像。修正后复测至第 16.6 秒，909 个浏览器动画回调间隔最长 16.8 毫秒。

**本机性能**　Chrome、Apple M1 Pro、ANGLE Metal、夕阳、高画质。固定 1920 × 1080，按开、关、开、关各测两轮，唯一变量是是否启用近景车。每轮每个机位去掉 4 帧预热后统计 45 帧。耗时包含绘制提交和像素同步读回。相同绘制量的俯拍也有波动，不宜把小幅下降解释为提速。

| 镜头 | 关闭时平均毫秒 | 开启时平均毫秒 | 平均绘制次数 | 平均绘制三角面数，含阴影等重复绘制 |
| --- | ---: | ---: | ---: | ---: |
| 开场俯拍 | 6.37 | 6.06 | 118.0 → 118.0 | 377260 → 377260 |
| 前轮 | 6.17 | 7.38 | 94.1 → 100.3 | 254188 → 433772 |
| 座舱 | 6.40 | 7.24 | 97.6 → 100.8 | 275532 → 378100 |
| 前翼与悬挂 | 7.97 | 8.40 | 118.2 → 125.5 | 399133 → 604154 |
| 发车 | 8.75 | 8.18 | 153.1 → 153.1 | 495975 → 495975 |
| 一号弯俯拍 | 7.10 | 6.73 | 117.7 → 117.7 | 275115 → 275115 |
| 硬胎特写 | 8.22 | 8.25 | 103.1 → 117.7 | 258525 → 649117 |
| 后侧跟拍 | 8.56 | 8.32 | 132.7 → 148.7 | 370990 → 783342 |
| 终点 | 8.47 | 8.55 | 134.4 → 150.4 | 344939 → 757291 |

测试结束时，纹理分配估算 135.02 → 169.11 MiB，缓冲区 14.61 → 23.24 MiB。合计多 42.72 MiB，未计入浏览器或驱动的其他分配。本机服务两轮平均载入到隐藏加载画面为 1.68 → 1.84 秒。另测开启自适应和声音、初始 1080p 播放至 47.7 秒，共采到 2,793 个浏览器动画回调间隔，平均 16.67 毫秒，P95 为 16.7 毫秒，最长 16.8 毫秒。此项没有测量独立显示帧或其他硬件。

**验证范围**　严格类型检查通过。驾驶及碰撞、16 辆车与 15 条路线的组合、1,065 次过线和 25 次进站检查通过。最终预绘版本检查了第 28 圈 20 个车载时间点。关闭或模拟缺失高精度资源时都能回到 F26。高精度开关对开场俯拍的缩图平均像素差为零。网页与离线单文件的 35 个短片时间点，160 × 90 缩图平均像素差均为零。两份 MP4 已完整解码，均含 48 kHz 双声道与模型署名。[成片与车载截帧](../../output/stock-car/APEX-Shanghai-MCL39.jpg)取自导出的 MP4。车载视频录在预绘修正之前，修正后另查了车载静帧和实时短片。尚未实测手机或其他 GPU。

**复查方法**　在 `output/stock-car` 提供本机 HTTP 服务，端口 18727。下列脚本从本源码目录运行，需要 Playwright 能调用 Chrome，视频检查还使用 FFmpeg 和 ffprobe。

- `node replay-portrait-test.cjs` 检查 20 个车载时刻、高画质、关闭近景模型、标准画质及模型 404 四种情形。加 `--record` 实录第 28 圈。
- `DPR=1.5 node replay-performance.cjs --film` 固定分辨率测试。加 `--base` 切换为全 F26，改用 `LIVE_UNTIL=47700 DPR=1.5 node replay-performance.cjs --film --live --adaptive` 记录有声播放至片尾前 0.3 秒的动画回调间隔。
- `APEX_SHOTS=/tmp/apex-online WEATHER=sunset node replay-test.cjs --film --shots` 截取网页画面，另设 `APEX_SHOTS=/tmp/apex-offline APEX_COMPARE=/tmp/apex-online` 加 `--offline` 对照单文件版。使用 `QUALITY=cinema WEATHER=sunset node replay-test.cjs --film --export` 导出 48 秒短片。

## 第二十一版 · 上海站维修区、远楼和车队涂装 · 2026 年 12 月 15 日

[本机有声发车](http://127.0.0.1:18727/APEX.html?replay=shanghai25&launch=1&quality=high&adaptive=on&lang=zh&weather=sunset&edition=21) · [实时录屏](../../output/stock-car/APEX-Shanghai-Paddock-Live.mp4) · [48 秒成片](../../output/stock-car/APEX-Shanghai-Paddock.mp4) · [同机位前后对比](../../output/stock-car/上海站-屋顶与赛车对比.jpg) · [涂装特写](../../output/stock-car/上海站-涂装特写.jpg) · [素材出处](../../output/stock-car/模型与环境素材声明.md)

开场右侧维修区用 [Innerscene 双风扇机组](https://www.innerscene.com/tools/library/3d-parts/rooftop-packaged-air-conditioning-unit-9e9a0ddd)和 [tevy 通风管](https://tevy.dev/models/rooftop-vent-stacks)。两个 CC0 模型合成一组 2,350 个三角面、104,328 字节的部件，十组共用几何和材质，按距离分区显示。第一次进入上海时加载，失败时保留低细节屋面。[屋面与窗格](shanghai-roofs.ts)使用静态贴图。[上海站建筑](shanghai.ts)增加采光带、管线、内场接待楼与多层天际线。高机位提高相机近裁剪距离，解决铺装与下层草地争抢深度造成的闪块。

20 辆车仍用本项目的 F26。[赛事车模](formula-build.mjs)近景版 94,476 个三角面，共 35 个网格。用[同一张图集的坐标](field-panels.json)将[十队字样和车号](grid-decals.ts)投到车身，三档精度共享分色。轮胎压纹和字样合到一张双通道纹理，换胎只换材质，每辆近景车省去四个字样网格。车库独立的 27 号 F26 未更换。MCL39 候选作者声明采用概念底盘，SF-25 未核实模型和贴图的制作来源，RB21 同面数的多个条目许可不同，这三款保留在研究候选。没有取得车队原版文件。屋顶形制和城市轮廓也属于演示重建。

**本机对照**　Chrome、Apple M1 Pro、ANGLE Metal、高画质、夕阳。1280 × 720 固定缓冲区，关闭自适应，按旧、新、新、旧顺序各跑一轮，每轮每个机位去除预热后同步读回 45 帧。表中为两轮均值，时间含绘制提交和等待读回，不能直接换算成整机帧率。

| 镜头 | 第二十版平均毫秒 | 第二十一版平均毫秒 | 平均绘制次数变化 |
| --- | ---: | ---: | ---: |
| 开场俯拍 | 2.60 | 2.74 | 111 → 116 |
| 正俯拍车阵 | 2.28 | 2.56 | 70 → 76 |
| 追车 | 3.97 | 3.88 | 240 → 234 |
| 入弯 | 1.99 | 1.99 | 120 → 115 |

测量结束时纹理存储估算 103.71 → 110.96 MiB，缓冲区 14.28 → 14.23 MiB，不含浏览器与系统的全部显存。另在 1280 × 720 窗口、初始 1920 × 1080、自适应、开声状态下从起跑前 10 秒播放至起跑后 16.6 秒。记录 1,586 个浏览器动画回调间隔，平均 16.67 毫秒，P95 为 16.7 毫秒，最长 16.8 毫秒。手机仅检查模拟视口。

常规构建直接用已打包的机组。需要重新制作时按 [pack-rooftop.mjs](pack-rooftop.mjs) 顶部的两个地址下载到本地，在此目录运行 `node pack-rooftop.mjs hvac.glb vent.glb`，脚本核对 SHA-256。修改图集或车身时依次运行 `node formula-build.mjs --field`、`node grid-lod.mjs` 和 `node build.mjs --garage`。旧网页做性能对照时同时给 `replay-performance.cjs` 设置 `APEX_HTML` 和 `APEX_GRID_DIR`，后者指向与网页配套的 F26-field.glb 和 F26-distance.bin 所在目录。

严格类型检查、车库换车换场和碰撞、240 种车辆与赛道组合、1,065 次过线和 25 次进站通过。沿用下节回放检查，网页和断网单文件版 30 个时间点的 160 × 90 缩图像素一致。旧版 MP4 保留作对照，本地网页链接始终载入当前构建。

标准画质下模拟屋顶模型加载失败，验证了备用屋面和发车入口，蒙扎未请求该文件。车库远程下载、缓存、取消与损坏重试通过。实时录屏 1280 × 720、30 fps、803 帧，逐帧成片 1920 × 1080、24 fps、1,152 帧。两份 MP4 均保留 48 kHz 双声道和录音署名，已完整解码。

## 第二十版 · 上海站空中开场与一号弯导播 · 2026 年 12 月 15 日

[本机有声发车](http://127.0.0.1:18727/APEX.html?replay=shanghai25&launch=1&quality=high&adaptive=on&lang=zh&weather=sunset&edition=20) · [26.7 秒实时录屏](../../output/stock-car/APEX-Shanghai-Flyover.mp4) · [48 秒成片](../../output/stock-car/APEX-Shanghai-Director.mp4) · [成片分镜](../../output/stock-car/上海站-导播分镜.jpg) · [操作说明](../../output/stock-car/车库说明.md)

沿用第十九版的赛车运动、录音与配乐。参考 OpenAI 的 [Two Taps 制作拆解](https://developers.openai.com/showcase/two-taps)，先在 3D 场景里预演，再检查连续动作和切点。按 [Sora 2 镜头指南](https://developers.openai.com/cookbook/examples/sora/sora2_prompting_guide)用高位广角交代空间，每镜保留一个主要动作。全部画面由本地 Three.js 渲染。

| 默认导播，按下有声发车后 | 48 秒短片 | 画面 |
| --- | --- | --- |
| 0–4 秒 | 0–4 秒 | 从主直道上方约 35 米下降至 18 米，沿维修区一侧看向主看台、门架与夕阳。 |
| 4–7 秒 | 4–7 秒 | 斜俯拍发车格，向杆位滑行。短片接轮胎、头盔和前翼特写。 |
| 7–9.5 秒 | 12–15.5 秒 | 门架灯亮到第五组。近景隐藏重复的界面灯。 |
| 9.5–12 秒 | 15.5–18 秒 | 切至距地 1.22 米的固定机位，半秒后熄灯，让车阵冲向镜头。 |
| 12–20.5 秒 | 18–26 秒 | 跟住前排，逐渐压低机位。实时版接看台前的固定机位，短片接追车与车载。 |
| 20.5–25.5 秒 | 26–28.5 秒 | 从内场上空横移俯拍一号弯。实时版接车载，短片切入并排争位。 |

[导播代码](replay-shots.ts)把发车镜头固定在计时线坐标系，一号弯取领跑车后方约 10 米作为注视点。实时时间轴提前 5 秒至 −10 秒，第一组灯和赛场录音仍从 −5 秒开始。仅默认 81 号车的自动导播使用新开场，手动切换与其他车的跟拍保持独立。[起跑灯](replay.ts)用一张纹理绘制两排灯，只在亮灯数量变化时更新。

**本机验证**　Chrome 通过 ANGLE Metal 使用 Apple M1 Pro。高画质、夕阳、开声、自适应，1280 × 720 窗口，初始渲染 1920 × 1080。从开场到发车后 16.6 秒，1,586 个浏览器动画回调间隔平均 16.67 毫秒，P95 为 16.7 毫秒，最长 16.8 毫秒。这只衡量本机这一段的回调节奏。手机仅检查了 390 × 844 视口的构图。

严格类型检查、构建、1,065 次过线和 25 次进站回归通过。网页与离线版短片 30 个时间点的 160 × 90 缩图像素一致。另检查了实时导播 15 个切点附近的构图、选车、灯序、跳转、暂停和静音。实时录屏为 720p、30 fps、801 帧，逐帧成片为 1080p、24 fps、1,152 帧，均保留 48 kHz 双声道和素材署名，完整解码通过。

复查时沿用下方的构建、计时和录音检查。设置 `WEATHER=sunset`，执行 `node replay-test.cjs --shots` 和 `node replay-test.cjs --offline --shots`。用 `APEX_SHOTS` 分别指定输出目录，离线检查时将 `APEX_COMPARE` 指向网页截图目录。成片使用 `QUALITY=cinema node replay-test.cjs --film --export`，帧间隔使用 `DPR=1.5 node replay-performance.cjs --live --adaptive`。

## 第十九版 · 上海站现场声与过弯 · 2026 年 12 月 15 日

[本机有声发车](http://127.0.0.1:18727/APEX.html?replay=shanghai25&launch=1&quality=high&adaptive=on&lang=zh&weather=sunset&edition=19) · [约 22 秒无配乐实录](../../output/stock-car/APEX-Shanghai-LiveStart.mp4) · [48 秒短片](../../output/stock-car/APEX-Shanghai-Trackside.mp4) · [看台近景](../../output/stock-car/上海站-看台飞驰.jpg) · [操作说明](../../output/stock-car/车库说明.md)

### 录音与混音

rfhache 在 2007 年巴西大奖赛录制了 [F1.BR.06.RaceStart.wav](https://freesound.org/people/rfhache/sounds/60051/) 和 [F1 BR 07 2P MSBraking1turn.wav](https://freesound.org/people/rfhache/sounds/44289/)。起跑年份以作者在原页的更正为准。两段均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。构建源文件为 Freesound 提供的高质量立体声 MP3 [60051](recordings/60051.mp3) 和 [44289](recordings/44289.mp3)。截取、调整电平、淡入淡出和混音见 [grid-score.py](grid-score.py)。[素材声明](../../output/stock-car/模型与环境素材声明.md)和车库列出出处，浏览器导出的上海站有声 MP4 附带 XMP 署名。转码或分享时应另保留署名，以免元数据被去掉。

实时起跑把源文件的约 93.4 秒对齐熄灯，倒计时与发车共使用 24 秒剪辑。麦克风在看台对面时，合成引擎随赛车驶过改变音高和声像，车内机位降低现场声。倍速、离开片段和录音加载失败时只用合成声。断网版验证可播放，模拟请求失败后仍有 20 路合成声。历史录音只用于营造气氛。

### 动作与画面

[过弯路线](replay-path.ts)用上海站弯道的入弯、弯心、出弯位置生成曲线，按局部弧长修正行进距离。[争位](replay-timing.ts)先给并排车辆留出各自的空间，再逐渐回到这条线。车身与前轮方向取自车辆前后位置。驾驶和保险杠机位保持固定。短片从发车到最后冲线镜头前按原速剪辑，结尾保留慢镜。

主看台下层和弯道看台的前三排按 16 米分段。[近处观众](shanghai-crowd.ts)用合并的立体几何和顶点着色器做动作，远景用同一批座位、肤色和衣着生成贴图。标准、高、电影档分别在 46、86、144 米以内显示立体观众，离开时多留 6 米。人物按赛道机位制作，近距离仍能看到多边形。

### 本机检查

Chrome 通过 ANGLE Metal 使用 Apple M1 Pro，高画质、夕阳、1280 × 720 窗口。开声自适应测试覆盖倒计时至熄灯后 13.5 秒，统计浏览器动画回调间隔。高分屏一栏为初始渲染尺寸，运行中允许调整。结果仅覆盖这段场景和设备。

| 版本 | 初始尺寸 | 间隔数 | 平均 | P95 | 超过 40 毫秒 |
| --- | --- | ---: | ---: | ---: | ---: |
| 18 | 1280 × 720 | 1097 | 16.67 ms | 16.7 ms | 0 |
| 19 | 1280 × 720 | 1096 | 16.67 ms | 16.8 ms | 0 |
| 19 | 1920 × 1080 | 1097 | 16.67 ms | 16.7 ms | 0 |

关闭自适应并同步读回像素，720p 发车车群平均绘制次数从 233 增至 237.22，三角形从 658490 增至 713126，45 帧耗时中位数从 3.7 增至 4.1 毫秒。新增的看台对面机位测得 4.7 毫秒。设备忙碌时录屏仍可能掉帧。网页和离线版短片抽取 20 帧缩图，平均像素差均为 0。逐帧导出 1080p、24 fps、1152 帧，双声道 48 kHz，解码检查通过。

首圈末弯取发车后 93.35 至 95.15 秒，每 25 毫秒测一次前后 125 毫秒的行进方向。中线路径与新版路径的方向变化峰值分别约 271°/秒和 68°/秒，最低车速约 164 和 167 km/h。此项衡量回放的运动，不能当作真实遥测。保留 1065 次过线和 25 次停站，在 125 毫秒采样下，纵向间距小于 5.6 米时横向中心间距最小 2.381 米，未做逐三角形碰撞判定。

重新混音用 `python3 grid-score.py ../../output/stock-car/assets/shanghai-racing.aac`，依赖 NumPy、ffmpeg。随后用 `node build.mjs --garage` 构建。用 `node replay-timing-test.mjs` 验证动作，`node replay-launch-test.cjs --corners` 录到一号弯并检查音轨，`node replay-performance.cjs --live --adaptive` 验证实时帧间隔。车库切换、试驾、碰撞和署名回归通过。下方为旧版记录，原混音命令已由本节替代。

## 第十八版 · 上海站发车 · 2026 年 12 月 15 日

[有声发车](http://127.0.0.1:18727/APEX.html?replay=shanghai25&launch=1&quality=high&adaptive=on&lang=zh&weather=sunset&edition=18) · [无配乐起跑](../../output/stock-car/APEX-Shanghai-Start.mp4) · [成片](../../output/stock-car/APEX-Shanghai-Grid.mp4) · [预览](../../output/stock-car/上海站-车阵预览.jpg) · [操作](../../output/stock-car/车库说明.md) · [署名](../../output/stock-car/模型与环境素材声明.md)

发车入口用 `launch=1` 停在灯亮前，点「有声发车」或按 M 后开始。原有完整赛程入口仍直接播放。实时版由 [grid-audio.ts](grid-audio.ts) 驱动 20 路车辆声，按机位、距离、转速和挡位调整混音。短片使用 [grid-score.py](grid-score.py) 随剪辑重新编排的固定音轨。两者均为声音设计，转速和回声都没有用实车录音标定。

- [赛车材质](grid-materials.ts)处理胎侧、轮圈、漆面和碳纤维。高画质与电影档采集静态场景反射，离开主直道时淡出。[看台和绿化](shanghai-public.ts)用分层人群、旗帜、树冠和灌木补充远近层次。观众适合赛道机位，贴近时仍能看出平面。
- [近景车辆](replay-cars.ts)保留跟拍对象的完整模型，[两档远景车辆](grid-distance.ts)按距离合批。倒计时期间复用静态阴影。回放沿用 WebGL 2 硬件渲染和自适应分辨率，不改系统设置。
- [行车插值](replay-timing.ts)保留过线时间，平滑 200 毫秒采样间隔和维修区出口。[回放时钟](replay-clock.ts)把短暂延迟分摊到后续帧，长时间挂起只补最多 120 毫秒。跳转与逐帧导出使用目标时间。按 60 Hz 采样，领跑车首圈相邻帧的最大速度变化从 6.497 降到 0.778 米/秒。检查了 1,065 个过线时间与 25 次进站。

### 更新和检查

修改车模时依次运行 `node formula-build.mjs --field` 和 `node grid-lod.mjs`。调整混音时用 NumPy 和 ffmpeg 运行 `python3 grid-score.py ../../output/stock-car/assets/shanghai-grid.aac`。然后运行 `node build.mjs --garage` 一并更新网页、离线版和声明。原第十七版构建步骤供回查。

沿用下方的回放与车库回归，追加 `node replay-launch-test.cjs` 检查发车、红灯、K 键录制、暂停和静音。用 `node replay-performance.cjs` 取固定机位的同步读回耗时，用 `DPR=2 node replay-performance.cjs --live --adaptive` 测开声后的浏览器帧间隔。DPR 分别设 1 和 2，两种加载方式分开跑。网页版与断网单文件版 20 张取样的缩小图比较一致。手机只测了桌面 Chrome 的窄窗口。

### 发车实测

2026 年 12 月 15 日，Chrome 通过 ANGLE Metal 使用 Apple M1 Pro，高画质、夕阳、1280 × 720 窗口。固定尺寸试验关闭自适应，发车后 0.26 秒开始，每个机位预热 4 帧再测 45 帧。两版在不同时段运行，后台负载不同。提交的绘制次数和三角形数可以直接对照，耗时不能直接推算加速倍数。

| 起跑指标 | 第十七版 | 第十八版 |
| --- | ---: | ---: |
| 倒计时每帧绘制次数 | 745 | 156 |
| 发车每帧绘制次数 | 745 | 233 |
| 发车每帧三角形数 | 2,340,178 | 658,490 |
| 纹理与缓冲区分配估算 | 108.02 MiB | 111.05 MiB |

分配估算不代表显存总量。发车固定机位同步读回的中位耗时，720p 第十七版 9.2 毫秒，第十八版在 GPU 占用接近 99% 时为 56.6 毫秒，负载下降后复测为 7.0 毫秒。1080p 两版分别为 11.2 和 5.2 毫秒。

独立开声播放约 18 秒，开启自适应，720p 和 1080p 初始尺寸下分别记录 1,091 和 1,096 次浏览器动画帧间隔，均无超过 40 毫秒的间隔。较早带绘制统计的 720p 试验有 36 / 972 次超过 40 毫秒。浏览器回调不等同于显示器实际呈现，无法保证全程 60 帧。

高负载时有一次 K 键录制只得到 14.07 秒 102 帧。第二次得到 12.3 秒 358 帧，10.67 秒后出现缺帧。交付的无配乐试听直接截取第二次的前 10 秒、300 帧，末尾 0.25 秒声音淡出。48 秒成片使用断网版逐帧导出，实测 1920 × 1080、24 fps、1,152 帧和 48 kHz 双声道。两条视频都用 ffmpeg 完整解码通过。

## 第十七版 · 上海站 · 2026 年 12 月 15 日

[放映成片](../../output/stock-car/APEX-Shanghai-Sunset.mp4) · [操作与限制](../../output/stock-car/车库说明.md) · [数据、模型和配色出处](../../output/stock-car/模型与环境素材声明.md)

按 Eric 的演示方向，车库旗帜默认进入 48 秒赛事剪辑。18 个镜头的时间、焦距和跟拍位置在 [replay-shots.ts](replay-shots.ts)。完整赛程供找镜头和选车。两种模式共享 [赛车涂装](replay-cars.ts)、[计时与行车路线](replay-timing.ts) 和 [播放与拍摄控制](replay.ts)。只有赛事模式请求车阵模型，不改写车库的车型或路线。车库庭院的 [树木](courtyard.ts) 随对应墙面分组显示。车库、赛事页和标签页图标均在 [build.mjs](build.mjs) 中绘制。

常规构建已包含 [本地分段数据](shanghai25-data.ts)，无需联网。更改 F26 赛事模型后先运行 `node formula-build.mjs --field`，再运行 `node build.mjs --garage`。普通 F26 继续使用原文件。

只有重新整理比赛数据时才需要 [pack-shanghai.mjs](pack-shanghai.mjs)。将素材声明所列 OpenF1 场次 9998 的 laps、pit、session_result、stints、position 五组响应按接口名保存为 JSON，将 Jolpica 的首圈保存为 first.json。将同场 81 号 2025-03-23 07:47:59 至 07:49:39 UTC 的 car_data 结果存为 speed.json，执行 `node pack-shanghai.mjs 数据目录`。程序检验发车序、总圈数及有正式计时的完赛成绩。参考速度取 81 号第 28 圈，按每辆车各段时间缩放。排位和交会仅在选定计时点有约束，进出维修区、横向线位、镜头与光照为表现需要制作。

### 在本机检查

启动 18727 端口的静态服务后，在此目录运行下列命令。浏览器测试需 Playwright、Chrome 与 ffmpeg，基准和待测文件用两个独立的临时目录保存。

```sh
node replay-timing-test.mjs
node garage-test.mjs
baseline=$(mktemp -d)
offline=$(mktemp -d)
APEX_SHOTS="$baseline" WEATHER=sunset node replay-test.cjs --shots
APEX_SHOTS="$offline" APEX_COMPARE="$baseline" WEATHER=sunset node replay-test.cjs --offline --shots
```

2026 年 12 月 15 日桌面 Chrome 检查了中英文入口、音乐启动、选车、选圈、变速、成绩页和回车库。1280 × 720 高画质固定分辨率下取 20 张净屏截图。两个版本的截图缩至 160 × 90 后，各帧 RGB 平均绝对差为零，回归门限为 4，未遮罩。观测帧最多 750 次绘制、2,346,220 个三角形（含辅助渲染）。手机仅模拟 390 × 844 视口，未测真机性能。全程每 125 毫秒检查一次纵向相距不足 5.6 米的车对，最小横向间距为 2.407 米。这项检查针对道路坐标，不涵盖三维网格的每个瞬间。

短片使用电影档、夕阳和项目的《余晖》混音，逐帧导出后完整解码，H.264 1920 × 1080、24 fps、1152 帧，AAC 48 kHz 双声道，音视频均为 48 秒。[抽帧预览](../../output/stock-car/上海站-镜头预览.jpg)来自本次 MP4。画面效果待 Eric 审阅。

## 第十五版 · 2026 年 12 月 15 日

[车库与拍摄操作](../../output/stock-car/车库说明.md) · [余晖与素材署名](../../output/stock-car/余晖-片尾署名.md)

[运镜](director.ts)在独立的模拟状态中按时间布置镜头，J 循环预览，Shift + K 实时录一轮。预热驾驶舱、场地和环境着色器后再启动自动录制。拍摄不会改写手动驾驶的转向、固定机位或计时。高画质和电影档启用[景深与高光](lens.ts)。离开运镜释放后期渲染目标。车库运镜复用静态阴影，干地车内跳过车漆反射相机。

[K 录制](capture.ts)在浏览器合成界面前读取 WebGL 输出。[本机编码](live.ts)对画面和声音使用同一条时间轴，暂停时扣除等待时间，结束时按画面长度处理 AAC 填充。浏览器缺少所需接口和编码器时回退到 MediaRecorder。编码分辨率按开始时画布固定，切换全屏后等比适配。实际帧率随设备负载变化。游戏声取自内部混音总线。录制时进入后台、打开对话框或风洞会暂停，刷新或关闭网页前先手动保存。

[逐帧导出](export.ts)按 Shift + J 启动。首帧起固定 1920 × 1080，按 24 fps 计算 1152 个画面，每帧按运动速度采样 2 至 10 次。浏览器 WebCodecs 编码 AVC，对已合成的 AAC 立体声做无损封装。背景页等待恢复，在前台按 Esc 取消。这个功能需要可用的 H.264 编码器和安全上下文，在本机服务与离线版桌面 Chrome 使用。封装器 [mp4-muxer 5.2.2](https://www.npmjs.com/package/mp4-muxer/v/5.2.2) 的模块、类型声明与 [MIT 许可](vendor/mp4-muxer-LICENSE.txt) 保存在 vendor 目录，原项目已停止维护，当前用途只读取项目自制音轨与本地编码帧。

在当前目录运行 `node build.mjs --garage` 后，`node capture-test.cjs` 检查静音、音轨、WebM 后备、暂停、画面与界面隔离。`node director-test.cjs --full` 通过本机服务检查整轮实录、车内录制与回到展车。`node export-test.cjs --offline --full` 在断网版验证取消恢复、导出、轨道长度、帧数与完整解码。均使用 Playwright、Chrome、ffmpeg 和 ffprobe。可用 APEX_SHOTS 更改输出目录。

### 重新生成多车剪辑

以下命令在本目录执行。需要 Python 3.10 以上及 NumPy。使用独立的临时目录，预留约 3 GiB。最后一步校验两份成片并更新 output/stock-car 下的放映版与母版。若改动配乐，最后一条命令更新用于一键导出的音轨，之后重新构建车库。

```sh
work=$(mktemp -d)
python3 film-score.py "$work/score.wav"
node film.cjs "$work" proof
node film.cjs "$work" render
node film.cjs "$work" finish
ffmpeg -i "$work/APEX-Last-Light.mp4" -map 0:a -c:a copy -f adts ../../output/stock-car/assets/last-light.aac
```

[剪辑脚本](film.cjs)直接驱动相同的 3D 运镜，按镜头切换车辆、展车地点和天气，增加宽画幅遮幅、片名和片尾。每帧按快门采样 2 至 12 次。色彩经过浏览器 8 位画布和 JPEG 中间帧，ProRes 422 的 10 位容器不会增加原始采样精度。[原创音轨](film-score.py)包含合成引擎、环境声与音乐。

## 第十四版 · 2026 年 12 月 14 日

- [天台与极光涂装](http://127.0.0.1:18727/APEX.html?car=930&track=monza&quality=cinema&lang=zh&site=roof&livery=pulse&weather=sunset&edition=14)从展车开始。车库按 B 切场景，试驾时按 B 仍然切天气。[展车场景](locations.ts)按需加载全景和同场 HDR，离开展车释放全景纹理、阴影图和预过滤光照。直接进驾驶舱时，返回展车才请求场景。紧凑模式把背景降到 2K。全景投影在接近墙面和极端视角有透视误差。
- 分享链接包含 `site=court|depot|roof|quay`、`livery=plain|coast|flare|pulse` 和 `paint`。指定图案且未指定车漆时采用推荐色。[调色面板](paint.ts)负责预览和取消，[车身图案](graphics.ts)使用变形前的坐标，车身碰撞后图案跟随钣金。F26 保留原翼板车号。[蒙扎](venues.ts)增加发车区车库号牌、观众和第一处减速弯附近的看台。
- `node build.mjs --garage` 生成网页、离线包和[声明](../../output/stock-car/模型与环境素材声明.md)。P900 EVO Mansory 单列造型参考。运行 `node locations-test.cjs --offline` 检查展车、预览取消、换车、试驾返回和三轮场景切换。去掉 `--offline` 可测本机版。用 `APEX_SHOTS` 设置截图目录，`SHOT_WIDTH` 设置桌面宽度。模拟检查使用 `node garage-test.mjs`，详见[车库说明](../../output/stock-car/车库说明.md)。

## 第十三版 · 2026 年 12 月 14 日

- [蒙扎黄昏](http://127.0.0.1:18727/APEX.html?car=930&track=monza&cockpit=1&quality=cinema&lang=zh&paint=%230B291C&weather=sunset&edition=13)默认进入 930 驾驶位。按 B 或在暂停页切换 `sunset`、`clear`、`overcast`、`rain`。未指定天气时蒙扎默认黄昏，其他场地默认晴天。两套 1K HDR、光照和玻璃刮扫在 [weather.ts](weather.ts)，旗帜、门架、灌木和遮影构件在 [venues.ts](venues.ts)。场地为演示近似模型，天气只影响呈现，不修改抓地和辅助制动。
- [reflections.ts](reflections.ts) 在电影和高画质分别用最高 20 Hz、11 Hz 的前向相机更新局部反射。930 车漆和湿路共用一幅图，采集时隐藏自身并断开采样，画外使用天空回退。标准档不采集。反射投影按近处路面近似，坡地、后向视角和出画物体有误差。刷新阴影分辨率后，必须先生成深度纹理才可复用阴影。
- [素材声明](../../output/stock-car/模型与环境素材声明.md)由 [garage-build.mjs](garage-build.mjs) 随正式车库生成。已使用车型直接取自车库目录，环境和未装车候选见 [sources.mjs](sources.mjs)。2026 年 12 月 14 日核过五台的公开元数据，Turbo S 的匿名下载接口返回 HTTP 401。未作模型质量验收，未替换 1975 年款。Car Concept 官方 GLB 与本机文件 SHA-256 一致。
- 构建用 `node build.mjs --garage`。运行 `node garage-test.mjs` 检查 240 种组合和出处，`node weather-test.cjs` 在 Chrome 断网连续切换三轮天气并检查图形错误、纹理和缓冲占用、双语、暂停和手机尺寸操作。截图目录可用 `APEX_SHOTS` 设定。驾驶、全车切换和资源复测见[车库说明](../../output/stock-car/车库说明.md)。

## 第十二版 · 2026 年 12 月 14 日

- [1975 款 911 Turbo 试驾](http://127.0.0.1:18727/APEX.html?car=930&track=monza&cockpit=1&quality=cinema&lang=zh&paint=%230B291C)默认进入驾驶位。车库里保留其他车型各自原有的机位。按 H 隐藏比赛信息，用方括号调视野，Page Up 和 Page Down 调座高。
- [车手视角](cockpit.ts)按车型分派座舱。930 沿用 Lionsharp 车身的窗框、翼子板、雨刷和外后视镜框。车内视图临时隐藏原来的玻璃和遮挡壳，切回其他机位时恢复。车内镜和左后视镜共用后向相机，左镜用其偏左的取景范围，无法还原两块镜面的真实视差。
- 依据[早期 3.0 Turbo 的照片和规格](https://supercarnostalgia.com/blog/porsche-930)补建[驾驶位](turbo-interior.ts)和[五连表](turbo-gauges.ts)。车身坐标以米计，内饰几何以毫米计。静态部件[按材质合并](cabin-batch.ts)，转向、指针与里程数字独立更新。转速、车速、单次里程接入模拟，油表和油温等用简化估计。四挡换挡点为演示调校，仍沿用原有轮胎、动力和驾驶辅助。车库说明中列出素材与许可。
- [场馆](venues.ts)复用混凝土纹理、树木贴图、窗面和实例化构件，补充蒙扎维修区、计时塔、跨线廊桥和发车灯。场景按现有路线搭建，没有导入整场扫描。
- 运行 `node build.mjs --garage` 生成服务器版和离线车库。用 `--classic` 替代 `--garage` 可同时更新独立 930 版。运行 `node garage-test.mjs` 检查四挡限转、换挡保护和 240 种车道组合。运行 `node driver-test.cjs --offline` 检查断网驾驶、切车和返回 930，测试从截图辨认怠速和升挡时转速针的位置。

## 第十一版 · 2026 年 12 月 14 日

- 车库版的[驾驶界面](racing.css)沿用第十版的配色与字标。左上显示排名、当前圈数和计时，红色细线按通过计时线后的行驶距离推进。[圈速与间隔](hud.ts)可用 F1、F3 或点击切页，在暂停菜单切换中英文。
- GT 与 F26 使用同一套[字形、转速灯和挡位提示](instruments.ts)。只有换挡可用且转速达到 7700 rpm 时，挡位才变红。F26 的[方向盘屏幕](formula-display.ts)按车身部件的世界矩阵更新，防止加速抬头时穿入外壳。车手视角仍固定朝向赛道。车型的动力与换挡逻辑未变。
- [赛道图](garage.ts)按起终点开始的 360 个采样点绘制，行驶方向由点序和有向面积确定。触屏左右箭头预览，点列表行才选择。支持按长度升序、降序或恢复默认。[风洞](wind.ts)增加刻度和当前机位反馈，侧风与来流动压沿用解析估算。
- 在本目录用 `node build.mjs --garage` 构建，再用 `node garage-test.mjs` 检查 240 种组合。安装 Chrome 和 Playwright 后运行 `node driver-test.cjs --offline`。连接本机 18727 服务时省略 `--offline`。截图目录由 APEX_SHOTS 指定，默认存入 /tmp/apex-ims。测试还会从 F26 加速与刹车帧中抽查挡位区域的亮度，以捕捉车内屏幕被遮挡的问题。

## 第十版 · 2026 年 12 月 14 日

车库默认使用自由调色，色卡和 RGB 仍可手动切换。打开面板时直接读当前车名和已保存的车漆，尝试颜色不会覆盖原色。车库与赛道去掉装饰序号，保留赛事车号和实际统计。字标和回头弯图形由内联 SVG 绘制，复用原有字库和离线构建。此次不修改驾驶 HUD、物理或光照。

车漆面板由 [paint.ts](paint.ts) 和 [paint.css](paint.css) 实现。车库链接支持 `mix=palette`、`mix=hsv` 或 `mix=rgb` 打开调色面板，`paint=%23194E37` 指定自选色。启动 18727 静态服务后用可加载 Playwright 的 Node 运行 `node paint-test.cjs`，也可设置 APEX_URL 指向其他端口的 APEX.html。

## 第九版 · 2026 年 12 月 14 日

印第安纳波利斯沿用原有赛道中心线，加入了 USGS 3DEP 的高程和横坡。[数据来源、配准和精度](../../output/stock-car/assets/routes/README.md)区分了实测点、拟合路面和近景建筑。日常构建直接读取 ims-profile.ts 和 ims-2016.bin。重新获取扫描时需 Python、NumPy、SciPy、laspy[lazrs] 和 curl，在仓库根目录运行以下命令。第三步会重写这两份派生数据，第二步的 --las 选项另外输出本地米制 LAZ。

```sh
python3 experiments/stock-car/ims-fetch.py /tmp/apex-survey
python3 experiments/stock-car/ims-pack.py /tmp/apex-survey --las
python3 experiments/stock-car/ims-process.py /tmp/apex-survey
```

[全场预览](ims.ts)和[驾驶场景](ims-venue.ts)共用同一表面数据。车库按 L 查看预览，按 V 进入[风洞](wind.ts)。两个视图复用现有 WebGL 渲染器，退出时释放各自的几何体和事件监听。[挡杆](controls.ts)控制 Race 的换挡、断油和降挡保护。[F26](formula-build.mjs)是原创模型，可用 `node experiments/stock-car/formula-build.mjs` 重建。车手机位读取[方向盘显示屏](formula-display.ts)。第八版起的车库仍兼容原有选车和赛道参数。

新版独立入口为 [APEX-Garage.html](../../output/stock-car/APEX-Garage.html)。[车库说明](../../output/stock-car/车库说明.md)列出选车、换图、素材来源、构建方式和验证范围。下面的旧版章节留作历史记录。旧版单车文件及其原始素材未收入新版压缩包。

- [车库](garage.ts)由[构建脚本](garage-build.mjs)生成目录。[车模清单](fleet.ts)记录新增模型、轮轴和接触范围，[赛道清单](tracks.ts)记录路线与显示名称。模型适配需要 Chassis、四个转向节点、四个滚动节点及车漆材质。
- [扩充车系](expansion.ts)使用已导出的五台车。[直链目录](downloads.mjs)记录三台完整 GLB 的公开地址、SHA-256 与本地副本。[下载器](download.ts)按摘要缓存，源站错误或文件损坏时回退到同源副本。[458 和 Car Concept](import-rig.ts)与 [M4](club-rig.ts)在运行时重设轮组、车身和漆面。
- [语言切换](language.ts)支持中英文和 `lang=en`。服务版 [APEX.html](../../output/stock-car/APEX.html) 需 HTTP 服务，离线版可直接打开。[材质处理](surfaces.ts)将路面、混凝土和草地照片合成到已有纹理。
- [加载和回收](main.ts)保留庭院、天空和公共路面资源，切换时移除旧模型或场地。阴影通道对不透明车体只提交深度，防止复用的阴影材质引用上辆车的贴图。[车辆代码](vehicle.ts)负责轮组、变形与换色。[固定机位](pose.ts)单独适配了 H1 较高的车身。
- [赛道](track.ts)根据[中心线](circuit.ts)重新生成护墙与弯道。[通用场馆](venues.ts)共用建筑和植被绘制逻辑。上海与印第安纳波利斯各有独立的建筑。HUD、圈长、计时、碰撞、赛道预览使用相同的几何参数。

## 旧版独立入口

本目录和 [output/stock-car](../../output/stock-car/使用说明.md) 同属独立的课堂样板。直接打开 [离线 HTML](../../output/stock-car/APEX-27.html) 即可试驾，运行时不用启动服务。来源、许可、素材用法和验证范围见[使用说明](../../output/stock-car/使用说明.md)。

## 911 Turbo 经典版

2026 年 12 月 14 日加入[独立经典版](../../output/stock-car/APEX-930.html)，默认打开庭院。带 `?track=shanghai` 选择上海，附加 `&cockpit=1` 直接进座舱。车模作者及改动见[使用说明](../../output/stock-car/使用说明.md)。GT 和经典版分开打包，均可离线打开。

- [pack-classic.mjs](pack-classic.mjs) 只接收[该版本 930 原始 GLB](https://github.com/SafetImamovic/oxide/blob/88f776157a5d76e3105c32de7668883f72659fec/crates/examples/auto/resources/free_1975_porsche_911_930_turbo.glb)，校验 Git 对象后将节点变换应用到网格。排除原有地面、重复清漆壳和折射层，保留原始法线和 UV。前轮的静态转角已在绑定前消除。用 `node experiments/stock-car/pack-classic.mjs /path/to/free_1975_porsche_911_930_turbo.glb` 重建两个版本的模型，需安装 Basis Universal 或设置 `BASISU`。常规构建直接复用包内模型。
- [classic.ts](classic.ts) 处理漆面清漆、镜面玻璃、灯罩棱纹和展车环境。[courtyard.ts](courtyard.ts) 生成枝叶和用于反射的树影。庭院用视线反射方向和地面交点近似环境反射，赛道切回 HDR 环境。驾驶与展车共用车辆节点。驾驶画面只提交赛道场景。
- 砖墙和石板的 KTX2 均由 Poly Haven 的 JPG 转码。底色、OpenGL 法线使用 2K，合并通道使用 1K。用 `basisu -ktx2 -file INPUT.jpg -output_file OUTPUT.ktx2 -mipmap -no_alpha -q 225` 处理底色。法线改用 `-normal_map -q 240`，合并通道用 `-linear -q 190`。
- [race.ts](race.ts) 根据打包时嵌入的 `data-classic` 选择几何参数。经典版前后轴距中心约 1.2503 米、1.0633 米，轮胎半径 0.3202 米，车长约 4.37 米。展车静止前轮约 12°，驾驶起步回正。试驾沿用 GT 的驾驶辅助和动力参数，未用实车数据标定。

## 从现有素材构建

下列命令的起点是包含 `experiments` 和 `output` 的目录。构建会重写样板自身的 HTML。使用现有项目依赖时可直接执行。单独解压后需要 Node.js、three 0.184.0、meshoptimizer 0.18.1 和 esbuild 0.27.7。另做类型检查时，本次用的是 TypeScript 5.9.3 和 @types/three 0.160.0，仓库内对 r184 新增的 HDRLoader 做了局部声明。

```sh
node experiments/stock-car/build.mjs
node experiments/stock-car/test.mjs
```

使用 Chrome 和 Playwright 复查网页时，确保 Node 可以解析 `playwright`。三个浏览器检查默认把截图放在输出目录的 checks 子目录，也可在命令后指定截图目录。录像用到 PATH 中的 FFmpeg 和 libx264，会重写对应的 MP4。

```sh
node experiments/stock-car/browser-test.cjs
node experiments/stock-car/browser-test.cjs output/stock-car/checks-930 --classic
node experiments/stock-car/performance-test.cjs output/stock-car/APEX-930.html '&quality=high&adaptive=off'
node experiments/stock-car/lap-test.cjs
node experiments/stock-car/cockpit-test.cjs
node experiments/stock-car/performance-test.cjs
node experiments/stock-car/performance-test.cjs output/stock-car/APEX-27.html '&quality=high&adaptive=off' stress
node experiments/stock-car/record.cjs
node experiments/stock-car/record.cjs --cockpit
```

[椭圆赛道测试](lap-test.cjs) 通过 `?drive` 打开固定保险杠视角，用按键控制油门，跑过一整圈后检查换挡、接触、过线和 F1 圈速。[上海座舱测试](cockpit-test.cjs) 通过 `?track=shanghai&cockpit=1` 进入座舱，检查起跑、超车、F3 间隔、暂停、座高和视野、横竖屏及离线切换赛道。脚本还比较直道上向左和向右打方向时提交给 WebGL 的观察矩阵，验证车位变化时视线方向保持一致。在支持 WEBGL_lose_context 的浏览器上会主动模拟一次上下文丢失并检查暂停和恢复。

[物理与机位测试](test.mjs) 按 120 Hz 验证转向回正、刹停、路肩、弯道、过线、偏心碰撞、擦墙、机位方向和轮组。键盘手感可用同一条件复测，在椭圆直道以 25 m/s 松油，按 D 0.25 秒后松开 1 秒，记录横向位移。第三版为 2.026 米，第四版为 0.865 米。路肩和惯量等参数为演示调校值。

[渲染开销测试](performance-test.cjs) 可以指定 HTML 路径和附加查询参数。离线 Chrome 以 1440 × 900 打开上海座舱，预热 12 帧，采样 90 帧，循环切换全部机位两次并确认纹理和缓冲区用量不再增加。另用 `stress` 在暂停菜单里轮换三档画质两次，每次同时检查座舱和跟车机位，再注入持续 300 毫秒的慢帧和 60 Hz 的正常帧，断言实际绘制尺寸先降后升。

按 WebGL 2 的纹理分配、各级缩略图、压缩格式块大小、立方体面数和删除调用估算用量。另计顶点和索引等缓冲区，不含默认帧缓冲、多重采样、浏览器或驱动内部开销。逐帧读回一个像素以等待 GPU，耗时受环境影响，不能直接推算玩家帧率。统计口径及本机结果见[第五版使用说明](../../output/stock-car/使用说明.md)。

## 调整演示

- [race.ts](race.ts) 按固定 120 Hz 步长计算键盘转向、抓地力、驾驶辅助、碰撞和计时。速度是平面合速度，接触时先分解出纵横速度。演示重播从相同起点出发，接触触发慢放。
- [circuit.ts](circuit.ts) 从 [上海路线数据](../../output/stock-car/assets/Shanghai.csv) 计算中心线、左右路宽、曲率和制动速度。赛道图、车辆与 [上海场馆](shanghai.ts) 共用这条线。
- [timing.ts](timing.ts) 记录同一位置的通过时间，供 [驾驶界面](hud.ts) 显示相对间隔和个人最佳圈速差。信息窗、踏板、近车提示和暂停菜单的样式见 [sim.css](sim.css)。
- [pose.ts](pose.ts) 用赛道切线、横坡和前后轴高度差定位手动驾驶机位。外部车身另加偏航，跟车镜头保持固定距离和焦距。独立碰撞演示由 [main.ts](main.ts) 切镜。
- [cockpit.ts](cockpit.ts) 放置左舵驾驶机位，渲染后视镜和车内仪表。[instruments.ts](instruments.ts) 用静态字形贴图和着色器显示实时数据。[wheel.ts](wheel.ts) 生成方向盘、拨片和手套，并按前轮转角更新。
- [vehicle.ts](vehicle.ts) 处理材质换色、四轮运动、局部凹陷和火花。[details.ts](details.ts) 生成轮胎、格栅和碳纤维纹理。[gt-details.ts](gt-details.ts) 根据机位距离切换灯具、卡钳和轮毂。高画质在约 15 米和 45 米处切换，驶近和远离时采用不同阈值，避免反复跳变。
- [track.ts](track.ts) 在上海站共用一组动态索引，分别按前窗和后视镜的可见范围决定提交哪些路段。[shanghai.ts](shanghai.ts) 和 [shanghai-details.ts](shanghai-details.ts) 分区绘制建筑和维修工位。[scenery.ts](scenery.ts) 负责椭圆试车场。
- [quality.ts](quality.ts) 定义三档画质、像素上限和自动调节规则。指定 `?track=shanghai&cockpit=1&quality=cinema&adaptive=off` 以固定电影档拍摄。录制脚本固定高画质且关闭自适应，防止取帧时钟触发缩放。
- [index.html](index.html) 是页面模板，入口由 [build.mjs](build.mjs) 将程序和素材一起写入。页面只装载一份车身网格，再给对手车使用不同的车号贴图。独立 91 号 GLB 供其他场景复用。
- [record.cjs](record.cjs) 从网页的三维画面取帧，保留车内仪表，不含网页叠层。默认生成碰撞短片，加 `--cockpit` 生成 23.2 秒上海座舱短片。第 3 秒与第 4.5 秒分别输入 A 和 D，展示变道、回正和超车，按转速合成引擎声。两段均为 1080p、30 fps。网页不依赖视频。

## 重新处理车模

运行 `node experiments/stock-car/export-details.cjs` 会从两个基础 GLB 和网页近景零件生成、重新导入并检查 [27 号](../../output/stock-car/XZ-27-GT.glb) 和 [91 号](../../output/stock-car/XZ-91-GT.glb) 精细版。依赖同样的 Chrome 和 Playwright。导出时只保留近景部件，排除远景轮毂。网页直接从压缩底模装配，无需先导出精细版。

修改基础 27 号 GLB 或 91 号动态贴图后，用 [pack-car.mjs](pack-car.mjs) 重建网页专用素材。脚本使用 Basis Universal 命令行程序（本次为 1.16.3），默认查找 PATH 中的 `basisu`，也可以设置环境变量 `BASISU`。普通构建已带压缩素材，可跳过这一步。

```sh
node experiments/stock-car/pack-car.mjs
node experiments/stock-car/build.mjs
```

网格用 EXT_meshopt_compression 编码，并对解码结果逐字节校验。车漆与内饰用 KTX2 存储，轮胎保留 PNG，便于在画布叠加胎字。页面内嵌 Three.js 自带的 Basis 转码程序和 WebAssembly，按设备支持情况选择 GPU 格式。三档只上传所需尺寸的涂装及后续缩略图。切换画质会重新分配部分纹理，首次切换可能短暂停顿。

通常直接编辑 [XZ-27.blend](../../output/stock-car/XZ-27.blend) 或替换两份 GLB 更方便。需要复现转换时，以下路径按 [export_car.py](export_car.py) 的参数约定放在一个空的素材工作目录中。上游提交及链接见[素材出处](../../output/stock-car/使用说明.md)。

| 所需文件 | 素材工作目录中的位置 |
| --- | --- |
| 两份上游 Blender 文件 | `source/cars/XZ/bmw_m3_gt3.blend` 与 `source/cars/XZ/bmw_m3_gt3_wheel.blend` |
| 原始贴图 | `sr3/data/cars/XZ/textures/XZ_interior.png` 和 `XZ_Tire.png`，放在同一目录 |
| 27 号橙色图 | 将输出目录内的 `assets/paint-27.png` 复制为 `paint.png` |
| 91 号蓝色图 | 用下方命令绘制 `blue.png`，也可直接沿用已有蓝车 GLB |

用 Blender 4.5.3 LTS 测过。把环境变量 `ASSET_ROOT` 指向上述工作目录，导出到独立的 `rebuilt` 子目录，确认后再按需替换。页面中的动态换色版 91 号贴图用参数 `91` 生成，独立蓝色 GLB 的贴图用 `91-blue`。新绘制的字形会受本机字体影响。

```sh
node experiments/stock-car/livery.cjs "$ASSET_ROOT/blue.png" 91-blue
blender -b --factory-startup --disable-autoexec --python-exit-code 1 -P experiments/stock-car/export_car.py -- "$ASSET_ROOT" "$ASSET_ROOT/rebuilt"
```

脚本只按固定版本 XZ 的零件顺序设置材质。其他车型需要先重新确认网格、零件和贴图对应关系。
