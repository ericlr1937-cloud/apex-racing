# 扩充车型：作者、来源与改动

素材取自 [Stunt Rally Blender 源仓库的固定提交](https://github.com/stuntrally/blendfiles/tree/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars)。每台车仅加载该仓库中下列 `.blend` 的网格对象；原始文件不写入正式输出。原作者及许可按仓库内对应 `about.txt` 核对；原页面若已失效，以固定提交的作者记录为可复查依据。

| 输出 | 原作者与授权记录 | 原作链接 | 导出所用源文件 |
| --- | --- | --- | --- |
| `veneno.glb` | hasapeta；[Y7 作者记录](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/Y7/about.txt) 标为 **CC BY**；CryHam 导入和调校 | [BlendSwap 74455](https://www.blendswap.com/blends/view/74455) | [Veneno](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/Y7/veneno.blend)、[轮组](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/Y7/wheel.blend) |
| `focus.glb` | Neubi；[FN 作者记录](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FN/about.txt) 标为 **CC BY-SA**；CryHam 导入 | [BlendSwap 15406](https://www.blendswap.com/blends/view/15406) | [车身](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FN/Focus.blend)、[轮组](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FN/Focus%20wheel.blend) |
| `wrx.glb` | lubomircenovsky；[S8 作者记录](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/S8/about.txt) 标为 **CC BY-SA 3.0**；Tapio 做减面，CryHam 修法线与导入 | [BlendSwap 47523](https://www.blendswap.com/blends/view/47523) | [WRX](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/S8/wrx_08.blend) |
| `leszkikrov.glb` | clarabox；[LK4 作者记录](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/LK4/about.txt) 标为 **CC0**；CryHam 加内饰与调校 | [BlendSwap 18708](https://www.blendswap.com/blends/view/18708) | [Leszkikrov 4X4](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/LK4/Leszkikrov%202.blend) |
| `ford.glb` | computergeekman；[FR4 作者记录](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FR4/about.txt) 标为 **CC BY-SA**；CryHam 加内饰、展开 UV 与调校 | [BlendSwap 46446](https://www.blendswap.com/blends/view/46446) | [Ford FR4](https://github.com/stuntrally/blendfiles/blob/afaa907858d0e2c44936ca50a62ae4e3402ac2c8/cars/FR4/ford4.blend) |

这些是作者制作或作者明确上传为开放许可的模型，未采用来源不明的游戏提取模型。车名中的品牌仅用于识别模型；不代表品牌授权或合作。

## 本版修改

- 只读取网格对象，禁用源文件脚本；将车身、内饰和玻璃烘焙到统一朝向，车头指向 GLB 的 `-Z`。重定位前后轮，建立 `Chassis`、四个 `Steer_*` 与四个 `Wheel_*` 节点，以供现有 `vehicle.ts` 转向、旋转、换色和凹陷使用。
- 旧版外部贴图未随车传播；重新设置车漆、玻璃、内饰和胎面材质。轮面改为深色制动盘、银灰轮缘、五组双辐镂空结构及轮心螺栓，不再使用原先的实心轮盖。未增加外置资源。所有输出均不含图像，故无 KTX2 贴图压缩或转码依赖；几何数据用 `EXT_meshopt_compression` 无损压缩并逐项对照解码。
- GLB metadata 内写入车名、作者、许可、源记录和修改提示。完整构建方式见 `experiments/stock-car/export-expansion.py` 与 `pack-expansion.mjs`。

`focus.glb`、`wrx.glb`、`ford.glb` 是改编作品，按各自来源的 **CC BY-SA** 共享方式传播。S8 作者记录明确为 3.0；FN 与 FR4 记录未写版本，正式对外分发前应从原作者页面或许可文件确认具体版本，不能凭推测补成 4.0。Y7 作者记录为 **CC BY**，同样未写版本。这里如实保留上游标注。

2026-12-14：五台 GLB 经 Blender 4.5.3 导出，Node GLTFLoader + MeshoptDecoder 均能解析；检查了车头 `-Z`、四轮节点及半径、地面最低点约 0m、压缩逐 bufferView 回读。整车画面由接入者另行验收；本记录不代签最终美术或发布。
