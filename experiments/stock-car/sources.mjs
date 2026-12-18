// Page metadata checked against Sketchfab's public model API on 2026-12-14/15.
// These references have no runtime file, install button, or automatic network request.
const references = [
  [
    'Porsche 911 Turbo S',
    'n.brizitskaya',
    'porsche-911-with-interior-877b1bc1739f4a2bb65d62fd7ffd9f75',
    424043,
    37,
    48,
    '优先检查驾驶位。作者注明精细内饰，需核对方向盘拆件、仪表可读性和玻璃。与 1975 款分车型保留。',
    'Detailed interior claimed. Check steering parts, gauges and glass. A different generation from the 1975 Turbo.',
  ],
  [
    'Porsche 911 GT3 RS',
    'musiss',
    'porsche-911-gt3-rs-73a595bff7d5498fa1891c4a78787d26',
    368800,
    88,
    14,
    '作者列出座椅和仪表。需进一步核对原作者及素材来源，再评估材质合并。',
    'Seats and instruments listed. Verify original authorship and geometry sources before batching materials.',
  ],
  [
    'JDM style Drift Car',
    'SpatialNeglect',
    'jdm-style-drift-car-67613c6c3f8941479fb38b2c3506d319',
    423962,
    31,
    85,
    '有发动机和赛车桶椅。适合展示机械结构，优先检查贴图占用。',
    'Engine and bucket seats. Inspect texture memory and mechanical detail.',
  ],
  [
    'Ferrari SF-25',
    'Abu Saif',
    'ferrari-sf-25-11b53fd8dc324ab7b7fed6b43c62e398',
    399415,
    29,
    42,
    '作者页介绍的是实车，未说明网格与涂装的制作来源。先查授权链及上海站贴图，再判断是否适合特写。',
    'The description covers the real car. Verify mesh and livery provenance and Shanghai decals before close-ups.',
  ],
  [
    'Red Bull RB21',
    'MattDoesBlender',
    'rb21-d0df03c76c4e4958ad81e7df32991a72',
    456416,
    76,
    73,
    '同作者另有面数相同、许可不同的版本。尚不清楚文件关系，仅供外观对照。',
    'Other listings by the same user have the same triangle count and different terms. Visual study only.',
  ],
  [
    'Mercedes-Benz AMG GT 2015',
    'MMC Works',
    'mercedes-benz-amg-gt-2015-4d9e0a8cf9a844149bf6630da83eb97b',
    661904,
    34,
    2,
    '部件分离，作者注明内饰粗略，适合外部视角。保留 NoAI 标记。',
    'Separate parts, basic interior. Best for exterior views. Tagged NoAI.',
  ],
]
export const candidates = references.map(([name, author, slug, faces, materials, textures, zh, en]) => ({
  name,
  author,
  source: 'https://sketchfab.com/3d-models/' + slug,
  faces,
  materials,
  textures,
  zh,
  en,
  license: 'CC BY 4.0',
}))

const sky = [
  ['Empty Warehouse 01', 'empty_warehouse_01', 'Sergej Majboroda'],
  ['Rooftop Night', 'rooftop_night', 'Greg Zaal'],
  ['Docklands 02', 'docklands_02', 'Savva Zakharov'],
  ['Qwantani Sunset (Pure Sky)', 'qwantani_sunset_puresky', 'Greg Zaal / Jarod Guest'],
  ['Kloofendal Overcast (Pure Sky)', 'kloofendal_overcast_puresky', 'Greg Zaal'],
  ['Spruit Sunrise', 'spruit_sunrise'],
  ['Brick Wall 006', 'brick_wall_006'],
  ['Cobblestone Floor 01', 'cobblestone_floor_01'],
  ['Asphalt Track', 'asphalt_track'],
  ['Leather Red 02', 'leather_red_02', 'Rob Tuytel'],
  ['Aerial Asphalt 01', 'aerial_asphalt_01', 'Rob Tuytel'],
  ['Grass Ground', 'grass_ground', 'Charlotte Baglioni'],
  ['Precast Concrete Wall', 'precast_concrete_wall', 'Dimitrios Savva'],
  ['Large Sandstone Blocks', 'large_sandstone_blocks', 'Rob Tuytel'],
  ['Tree Small 02', 'tree_small_02', 'Rico Cilliers'],
  ['Island Tree 02', 'island_tree_02', 'Rob Tuytel / Rico Cilliers'],
  ['Shrub 03', 'shrub_03', 'Rico Cilliers'],
  ['Galvanized Sheet Metal', 'galvanized_sheet_metal', 'Amal Kumar'],
]
export const surfaces = sky
  .map(
    ([name, id, author]) =>
      '[' +
      name +
      '](https://polyhaven.com/a/' +
      id +
      ') · ' +
      (author ? author + ' · ' : '') +
      'Poly Haven · [CC0](https://polyhaven.com/license)'
  )
  .concat(
    '[Facade 021 A](https://ambientcg.com/view?id=Facade021A) · ambientCG · [CC0](https://docs.ambientcg.com/license/) · Shanghai facades, colour and ambient occlusion combined',
    '[F1 2025 McLaren MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34) · shunqi · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · #81 close-ups · concept chassis, simplified and re-rigged by APEX with revised textures, driver and materials',
    '[Rooftop packaged air conditioning unit](https://www.innerscene.com/tools/library/3d-parts/rooftop-packaged-air-conditioning-unit-9e9a0ddd) · Innerscene · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) · Shanghai pit roof',
    '[Rooftop Vent Stacks](https://tevy.dev/models/rooftop-vent-stacks) · tevy · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) · Shanghai pit roof',
    '[3 Trees for Free](https://opengameart.org/content/3-trees-for-free) · Robert Ramsay · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)',
    '[F1.BR.06.RaceStart.wav](https://freesound.org/people/rfhache/sounds/60051/) · rfhache · Brazil 2007 · Freesound · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · excerpts edited and mixed by APEX',
    '[F1 BR 07 2P MSBraking1turn.wav](https://freesound.org/people/rfhache/sounds/44289/) · rfhache · Brazil 2007 · Freesound · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · excerpts edited and mixed by APEX'
  )
  .join('\n')

export function sourceSheet(cars) {
  const table = cars
    .map(({ name, author, source, license }) =>
      [
        source ? '[' + name + '](' + source + ')' : name,
        author,
        license === 'Original' ? '项目原创' : license,
      ].join(' | ')
    )
    .join('\n')
  const shortlist = candidates
    .map(
      (c) =>
        '[' +
        c.name +
        '](' +
        c.source +
        ') | ' +
        c.author +
        ' | ' +
        c.faces.toLocaleString('en-US') +
        ' | ' +
        c.materials +
        ' / ' +
        c.textures +
        ' | ' +
        c.zh
    )
    .join('\n')
  return `# APEX 车型与环境素材声明

2026 年 12 月 16 日 · 课堂演示 · 独立项目，未获品牌或赛事方背书。素材许可与商标、涂装、车型设计的权利分别核对。

## 目前可驾驶的 ${cars.length} 台车

车型与原页 | 作者或制作方 | 素材许可
--- | --- | ---
${table}

按车型调整过缩放、朝向、轮组轴心、车漆、玻璃、灯光、碰撞、网格及纹理压缩。930 保留 Lionsharp Studios 的车身与窗框，仪表台、方向盘、五连表和驾驶位由本项目根据早期车型资料补建。Porsche AG 保留车辆设计权。F26 为本项目原创。

详见[车库与改动说明](车库说明.md)、[首批车型与轮组](assets/fleet/credits.md)、[扩充车款及相同方式共享条件](assets/expansion/credits.md)、[独立下载车型及标识例外](assets/downloads/credits.md)。原页未注明许可版本的保留原文，发布前仍需核对。[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) · [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/)。

## 《一圈之内》

海湾赛道、追逐编排、摄影、配乐和合成引擎声由 APEX 制作。两辆车按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。APEX 调整了车漆、轮组、灯光、驾驶舱、车手和运动。车侧回望试拍另制作了头盔细节、肩带与转头动作。

- [Ferrari 458 Italia](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6) 由 vicent091036 制作，使用 [Three.js r184 的 Draco 版](https://github.com/mrdoob/three.js/blob/r184/examples/webgl_materials_car.html)。
- [BMW M4 CSL 2023](https://sketchfab.com/3d-models/bmw-m4-csl-2023-26d05968e63b4fc28205cbb9abb0ea41) 由 Black Snow 制作，使用 [AshishB2000 优化的网格与纹理](https://github.com/AshishB2000/bmw-m4-csl-configurator/blob/main/ATTRIBUTION.md)。

人群声剪自 [HowardV](https://freesound.org/people/HowardV/sounds/264377/) 和 [Shane Vincent 与 GameSoundCon 2024 参演者](https://freesound.org/people/ShangusBurger/sounds/763932/) 的 [CC0 录音](https://creativecommons.org/publicdomain/zero/1.0/)，经滤波和混音。天空、路面、植被与混凝土出处见下方环境素材表。参考影片只用于分析拍摄手法。

## 《骤雨》

第三十三版新增灯组、刹车盘与卡钳近景、程序化岩层和海湾街景。APEX 按车型、油门、视角和环境合成公路车引擎，未按实车测量标定。下列 Freesound 录音采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)，经过截取、滤波和混音。

- [HowardV · small crowd cheering](https://freesound.org/people/HowardV/sounds/264377/) 用于海湾观众。
- [Shane Vincent 与 GameSoundCon 2024 参演者 · Loud Applause, Cheering, Whistling](https://freesound.org/people/ShangusBurger/sounds/763932/) 用于发车、冲线和实时驾驶看台。
- [TRP · Toronto wet street](https://freesound.org/people/TRP/sounds/616807/) 用于雨街底噪、轮胎排水和雨棚过车声。

精修版修正了 M4 右侧轮组镜像后的面朝向。胎壁和胎面细节、海湾路面修补痕迹、分道线磨损、排水构件与雨街积水反射由 APEX 制作，沿用下列原车模型和环境素材。

沿用《远行》的发车、老街、拉力及冲线镜头。新增 [Ferrari 458 Italia，vicent091036](https://sketchfab.com/models/57bf6cc56931426e87494f554df1dab6) 和 [BMW M4 CSL 2023，Black Snow](https://sketchfab.com/models/26d05968e63b4fc28205cbb9abb0ea41)，两车按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。采用 Three.js 和 AshishB2000 提供的压缩版，APEX 适配轮组、驾驶员、车漆、照明、反射和运动。详见[版本与来源](assets/downloads/credits.md)。

雨街使用 Greg Zaal 的 [Kloofendal Overcast (Pure Sky)](https://polyhaven.com/a/kloofendal_overcast_puresky)（Poly Haven，CC0）。海湾临街橱窗、旁观人群、车辆交替与天气为项目创作，场景经过艺术化处理。赛道实录来源同下方《逐光》。

## 《远行》

两版沿用下文《逐光》的赛车、911、山路四驱车与两段现场录音。巴黎街边停放的现代 i20 由 ANDREO12 与 CryHam 制作，斯巴鲁 BRZ 和轮组由 Socksthecat 与 CryHam 制作。APEX 为车辆重配车漆和车牌。[原模型与改动](assets/fleet/credits.md)按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 署名。

街道与塔身为拍摄搭建，透视距离经过压缩。外墙使用下列 Rob Tuytel 的砂岩材质。头盔造型及涂装、山地植被分布、弦乐与电子两套配乐由 APEX 制作。两种配乐共导出三份 MP4，均在备注中保留主要车模和现场录音的来源。建筑、设备和纹理的完整署名见下文。

## 《逐光》

20 辆方程式赛车沿用下文的 APEX F26 车阵和十组涂装，81 号主镜头换用 shunqi 的迈凯伦 MCL39。911 Turbo 由 Lionsharp Studios 制作，山路车为 clarabox 与 CryHam 的 [Leszkikrov 4X4](assets/expansion/credits.md)。街巷、临海柱廊、海湾大道、山路、赛道灯架和傍晚照明由 APEX 搭建。发车、超车和一号弯的车序为短片编排。

录音取自 rfhache 的 [RaceStart](https://freesound.org/people/rfhache/sounds/60051/) 与 [MSBraking1turn](https://freesound.org/people/rfhache/sounds/44289/)（巴西站，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用）。APEX 截取两段发车现场声和两段赛道旁录音，调整响度和时序，混入原创配乐、按车速生成的引擎声和环境音。两版 MP4 的备注均保留署名和来源。

## 《回环》与《入巷》

这两支短片使用上表中 Lionsharp Studios 的 911 Turbo 和下文 shunqi 的迈凯伦近景版。《回环》另使用 clarabox 与 CryHam 的 [Leszkikrov 4X4](assets/expansion/credits.md)，为后轮特写增设轮缘、刹车盘纹路、卡钳和螺栓。小巷与山路由 APEX 搭建，街景与路面使用下文列明的天空和材质。开头截取 rfhache 的[现场录音](https://freesound.org/people/rfhache/sounds/44289/)第 0.65 至 3.89 秒，调整响度、淡入淡出后与原创配乐和合成引擎声混合。录音按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。车辆、录音作者与来源也写入了 MP4 备注。

## 海湾大道与《三条路》

[海湾大道](assets/routes/Quays.csv)为 APEX 原创的闭合路线。滨水街区、观景轮、沿街商铺和指路牌由程序生成，行道树复用下列 Poly Haven 树冠。未使用外部城市测绘或真实街道贴图。911 沿用上表 Lionsharp Studios 的车身，本版调整灯罩的折射纹、轮圈加工纹、胎侧和边缘反光。

18 秒短片的城市与山路单独布景。城市段使用上述 911，上海段沿用下节车阵和 81 号近景，山路用 clarabox 和 CryHam 的 [Leszkikrov 4X4](assets/expansion/credits.md)。短片使用 APEX 合成的配乐和声音，未使用上海版里的现场录音。车辆署名和改动也保存在 MP4 的备注中。

## 上海站 · 赛事短片与完整赛程

上海站的树木和灌木采用 Poly Haven 的 Tree Small 02、Island Tree 02 和 Shrub 03，在 Blender 预渲染树冠、侧面与灌木丛。楼体局部使用 ambientCG Facade 021 A，发车横梁和起跑灯使用 Galvanized Sheet Metal。灯架和裁判台按取景自建，观众由程序生成。各项来源与许可见本页环境素材清单。

81 号特写使用 shunqi 的 [F1 2025 McLaren MCL39](https://sketchfab.com/3d-models/f1-2025-mclaren-mcl39-c6194270002b401bb25be7e35ab56e34)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用。[公开文件副本](https://huggingface.co/Kishorer75/f1-garage-madring/blob/main/f1_2025_mclaren_mcl39.glb) 内含相同来源及作者信息。作者创作的概念底盘参考 MCL39 涂装。APEX [近景版](assets/formula/MCL39-close.glb) 精简网格，重做转向轴和轮组、胎侧方向、纹理、车号、材质与磨损，并加入自制车手。轮胎效果根据换胎后里程近似，悬挂表现限于模型与材质。远景及标准画质继续使用 F26。

上海路线使用 [TUMFTM 原始路线和资料](assets/routes/README.md)，按 [FIA 赛道图](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) 校准长度和分段，参考 [2025 赛事说明第 24 节](https://www.fia.com/system/files/decision-document/2025_chinese_grand_prix_-_race_directors_event_notes_v2.pdf#page=7)布置路肩及蓝线。根据 [F1 高程示意图](https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc)估计起伏。场景按米制比例制作，缺少逐点高程、横坡和建筑测绘数据。

本项目用原创 APEX F26 搭建 20 台车。参考 [2025 赛季十支车队的涂装照片](https://www.formula1.com/en/latest/article/in-photos-every-2025-f1-car-livery-after-their-spectacular-f1-75-live.2BZTh37ifdxAASqub3X1HK)、[上海站照片](https://www.formula1.com/en/latest/article/what-the-teams-said-race-day-in-china-2025.4OUUnaslc0Iyfnkm9v7OTg)、[迈凯伦](https://www.mclaren.com/racing/formula-1/2025/chinese-grand-prix/the-2025-chinese-grand-prix-preview/)及[红牛车队](https://www.redbullracing.com/int-en/oracle-red-bull-racing-and-gate-io-announce-multi-year-partnership)公开资料，重新绘制车身分色、车号、头盔、胎壁、轮罩与部分赞助商字样。字形、位置和赞助组合为演示近似，可能与分站实车有出入。无车队原版模型、官方涂装文件、车手肖像或转播画面。商标归各自权利人所有。本演示与相关品牌及赛事方无合作或背书关系。

维修区机组和三联通风管取自下方列出的两份 CC0 模型。项目剔除机组门把手等细节、移除原贴图、重配顶点色、缩放并合并为 [Shanghai-roof.glb](assets/Shanghai-roof.glb)。参考[上海赛车场屋面翻修案例中的航拍照片](https://www.dupont.com/content/dam/dupont/amer/us/en/tedlar-pvf-films/public/documents/Tedlar%20Case%20Study%20NA%20FNL.pdf#page=1)制作金属接缝和圆形采光口。建筑、天际线与设备位置由项目搭建，未采用实景扫描或将照片贴入场景。

计时参考 [OpenF1](https://openf1.org/docs/) 2025 中国站正赛（session_key 9998）的[分段](https://api.openf1.org/v1/laps?session_key=9998)、[进站](https://api.openf1.org/v1/pit?session_key=9998)、[轮胎](https://api.openf1.org/v1/stints?session_key=9998)、[位置](https://api.openf1.org/v1/position?session_key=9998)、[结果](https://api.openf1.org/v1/session_result?session_key=9998)及 81 号第 28 圈速度。用 [Jolpica 首圈](https://api.jolpi.ca/ergast/f1/2025/2/laps/1.json)校准时间，按官方[发车顺序](https://www.formula1.com/en/results/2025/races/1255/china/starting-grid)和[最终成绩](https://www.formula1.com/en/results/2025/races/1255/china/race-result)核对。

完整赛程将分段时间映射到本项目的上海赛道。分段之间的速度、并排行车、超车位置和进站动作由程序估算，缺失的停车时长按 2.4 秒处理。短片按音乐选取片段并调整速度，不保证还原实际转播或事故。对外发布前另行核对数据、商标及素材授权。

两档远景车身由项目的 F26 经 meshoptimizer 减面生成。胎侧压字、轮圈拉丝、碳纤维、看台观众和旗帜由项目生成。主直道反射采自项目场景。上海站的树冠复用下方列出的树木素材。

现场声来自 rfhache 在 2007 年巴西大奖赛采集的两段立体声录音。起跑文件名中的 06 由作者在原页评论更正为 07。APEX 使用 Freesound 的公开高质量 MP3 试听版，本版截取起跑段 90.80–101.30 秒和刹车段 0–6.90、7.56–13.56 秒内的片段，调整响度、淡入淡出，与合成引擎和环境声混音。实时发车使用 shanghai-start.mp3，短片 shanghai-racing.aac 另配 APEX 原创音乐《余晖》。历史录音用于营造赛场氛围，不能代表上海 2025 年赛车原声。下列两条 Freesound 署名随含录音的成片一并保留。

## 车库、天空、地面与车内材质

工业仓库、暮色天台和港区码头使用 Poly Haven 的全景照片及同场 HDR 光照，分别压缩为 4K WebP 和 1K HDR，运行时将地面投影到车辆下方。车身的海岸、烈焰、极光图案与号码由 APEX 绘制，保留各原车模的许可与署名。

HDR 天空用于背景、环境光与反射，按演示视角旋转并调节曝光。树木、皮革与路面照片用作合成纹理。蒙扎建筑、看台、门架和旗帜为项目搭建的近似场景。赛道路线与印第安纳波利斯扫描的出处见[赛道资料](assets/routes/README.md)。

- ${surfaces.replaceAll('\n', '\n- ')}

车库《余晖》原版配乐、引擎声和环境声由 APEX 合成。浏览器逐帧导出使用 [mp4-muxer 5.2.2](https://www.npmjs.com/package/mp4-muxer/v/5.2.2)，© 2023 Vanilagy，MIT 许可全文保留在网页中。

## 研究候选，未装车

表内 ${candidates.length} 个模型均在 Sketchfab 公开接口标为可下载、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。表内是平台公布的数据与作者描述。下载权限、来源链、独立转向、驾驶位近景、贴图清晰度和实机开销尚未全部验证。面数和贴图数不能单独判断质量。单击车型查看原作者页面。

RB21 的[另一份模型记录](https://api.sketchfab.com/v3/models/f08279fe062b4485bbd21aaf9dc03f54)标注 CC BY-NC-SA。同面数不足以证明两个文件相同。另查到 [tevy 通用开轮赛车](https://tevy.dev/models/formula-car)提供 CC0、三级细节与可动部件，采用蓝白通用涂装，未装车。

原始发布页 | 作者 | 三角面 | 材质 / 贴图 | 适用场景和待核实事项
--- | --- | ---: | ---: | ---
${shortlist}

建议先对比 Turbo S 和当前 930 的驾驶位。固定座高、视野、赛道和光源，依次观察方向盘背面、表针与字面、前挡密封条、A 柱、后视镜和玻璃反射。另测首载时间、两车同屏帧时和连续换车后的纹理占用。两车代际不同，作为独立车型评估。

## 造型参考，未使用模型文件

[Porsche P900 EVO Mansory](https://sketchfab.com/3d-models/porsche-p900-evo-mansory-f50a2ebdccad40eb8d33319ced91fe43) · VTX · [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。2026 年 12 月 14 日[公开资料](https://api.sketchfab.com/v3/models/f50a2ebdccad40eb8d33319ced91fe43)显示作者未开放下载，单列为外观参考。
`
}
