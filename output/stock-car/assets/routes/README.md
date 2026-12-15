# 赛道来源与实测数据

## 海湾大道 · 第二十五版

[Quays.csv](Quays.csv) 的 24 个控制点由 APEX 设计。运行时闭合曲线全长 2,981.32 米，路面 15 米宽，左右各有 4 米余量。街区、塔楼、商铺、港湾和观景轮均为原创场景，未使用下述 TUMFTM、OpenStreetMap 或激光扫描数据。911 Turbo 和 XZ GT 模拟辅助驾驶圈速均为 67.89 秒。

## 真实赛道的路线来源

十四条赛道取自慕尼黑工业大学 [TUMFTM 赛道数据库固定版本](https://github.com/TUMFTM/racetrack-database/tree/e59595d1f3573b30d1ded6a08984935b957688e0/tracks)。[数据说明](https://github.com/TUMFTM/racetrack-database/blob/e59595d1f3573b30d1ded6a08984935b957688e0/README.md) 记载，研究团队将 GPS 中心线平滑处理，从卫星图像提取左右路宽。上游仓库附带 [LGPL 3.0](../TUM-LGPL-3.0.txt)，包内也有 [GPL 3.0](../GPL-3.0.txt)。地图数据来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，按 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。2026 年 12 月 14 日逐字节比对了十四份原始 CSV 和上游许可证。

游戏按中心线拟合闭合曲线，以米为单位重新采样。印第安纳波利斯使用实测高程，上海根据公开图表重建起伏，其余十二条外部路线沿用平面路面和原创近似场景。椭圆试车场采用数学曲线和倾斜弯道。下表为游戏内实测值，现实中的不同赛季、改线和测量方法可能产生不同结果。

## 上海国际赛车场 · 第二十二版

保留原始 CSV。运行时按 [FIA 赛道图第 2 页](https://www.fia.com/system/files/decision-document/2026_chinese_grand_prix_-_competition_notes_-_circuit_map_pit_lane_drawing_emergency_exits_map_battery_containment_area_and_red_zone.pdf#page=2) 将三维中心线从约 5,442 米校准至 5,451 米。两条分段线距计时线分别为 1,430 和 2,999 米。表中长度为游戏中心线弧长，车辆切弯、超车和进站都会改变实际行驶距离。

[F1 高程图](https://www.formula1.com/en/latest/article/highs-and-lows-which-f1-track-has-the-most-elevation-changes-.7I9JEcBw3R2AqXbnJ6hyvc)标注二号弯 21.1 米、后直道 13.7 米。游戏保留 7.4 米相对高差，沿程高度用平滑曲线估算。组合路肩和蓝线参考 [2025 年中国站赛事说明第 24 节](https://www.fia.com/system/files/decision-document/2025_chinese_grand_prix_-_race_directors_event_notes_v2.pdf#page=7)。[赛道参数](../../../../experiments/stock-car/shanghai-profile.ts)中的坡度落点、缓冲区宽度、路肩起止和周边建筑均为近似重建，缺少实测横坡和逐点扫描。

## 印第安纳波利斯扫描数据

来源为 [USGS 3DEP 公共领域机载激光雷达](https://registry.opendata.aws/usgs-lidar/)，使用 [Marion County 2016 点云](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/USGS_LPC_IN_Central_MarionCo_2016_LAS_2018/ept.json)。原始数据有位置、高度、回波强度和分类。画面颜色按高度和强度生成，未采集到现场的可见光纹理。该批次反映 2016 年场地，不能反映之后的改建。

- 下载范围覆盖整条赛道和周边建筑，553 块约 1,528 万点。用于表面网格的筛选范围内约 879 万点。扫描视图按 2 米网格取最高回波，填补空格、剔除孤立突刺并将高度放大 2.5 倍。地表下方、屋檐下和垂直外墙的细节会丢失。
- 对 TUM 路线做平移、旋转和约 1.15% 的尺度配准，使两套数据对齐。比赛距离保留 TUM 原值。805 个横截面都在 7 米半径内拟合路面，经异常点剔除与沿程平滑后，中心线高差约 4.2 米，最大横坡约 9.5°。驾驶时使用原比例高差。道路起伏和倾斜参与车身姿态与行驶计算，护栏和碰撞仍按游戏路线生成。
- 驾驶视图使用 6 米采样的远景。根据扫描的方位与轮廓重建主看台和维修区等近景。屋顶构件、计分牌、观众和广告由程序绘制，未逐件测绘。驾驶路线是四弯椭圆，扫描视图里的内场小路不能直接开进去。
- [重建脚本和步骤](../../../../experiments/stock-car/README.md)可另生成 Indianapolis-2016.laz。该文件含 7,397,435 个采样点，采用局部米制坐标，X 向东、Y 向北、Z 向上。参考位置为西经 86.2348°、北纬 39.796°，高程减去 222.5 米。该裁剪保留点的原始相对高度，不使用游戏配准或显示倍率。导入其他软件时核对坐标轴与单位。

| 赛道 | 标识 | 数据 | 单圈长度（米） | 最窄路面（米） | 最窄路肩（米） |
| --- | --- | --- | ---: | ---: | ---: |
| 上海国际赛车场 | `shanghai` | [上海](../Shanghai.csv) | 5451.00 | 10.25 | 0.45 |
| 蒙扎 | `monza` | [蒙扎](Monza.csv) | 5788.75 | 7.52 | 3.73 |
| 银石 | `silverstone` | [银石](Silverstone.csv) | 5885.12 | 11.28 | 3.39 |
| 斯帕 | `spa` | [斯帕](Spa.csv) | 6997.93 | 7.89 | 1.01 |
| 加泰罗尼亚 | `catalunya` | [加泰罗尼亚](Catalunya.csv) | 4647.68 | 8.60 | 1.21 |
| 红牛环 | `spielberg` | [施皮尔贝格](Spielberg.csv) | 4314.08 | 10.18 | 2.15 |
| 霍根海姆 | `hockenheim` | [霍根海姆](Hockenheim.csv) | 4567.33 | 7.40 | 3.19 |
| 奥斯汀 | `austin` | [Austin](Austin.csv) | 5504.31 | 11.16 | 0.50 |
| 英特拉格斯 | `saopaulo` | [Interlagos](SaoPaulo.csv) | 4303.01 | 8.98 | 4.00 |
| 墨尔本 | `melbourne` | [Melbourne](Melbourne.csv) | 5296.43 | 8.05 | 1.52 |
| 萨基尔 | `sakhir` | [Sakhir](Sakhir.csv) | 5403.18 | 10.78 | 0.50 |
| 雪邦 | `sepang` | [Sepang](Sepang.csv) | 5534.89 | 13.64 | 3.61 |
| 墨西哥城 | `mexicocity` | [Mexico City](MexicoCity.csv) | 4293.93 | 9.79 | 0.65 |
| 印第安纳波利斯 | `ims` | [Indianapolis](IMS.csv) | 4022.21 | 15.30 | 4.00 |
| 椭圆试车场 | `oval` | 程序生成 | 1227.93 | 18.80 | 0.00 |

最窄路面按每半米采样的左右路宽之和取最小值。最窄路肩表示任一侧从路面边线到护墙的最短横向距离，椭圆试车场的边线与护墙重合。急弯会缩窄内侧路肩，避免护栏折返。上海原有的 11 号和 14 号弯还保留了针对该站的单独调整。

## 如何复查

在含源码的项目根目录运行 `node experiments/stock-car/check-routes.mjs`。[检查脚本](../../../../experiments/stock-car/check-routes.mjs) 会校验十四个文件的 SHA-256 摘要，并检查十五条路线的起点、跨圈连续性和护栏方向。按游戏生成路面时的分段精度，十五条中心线和护栏顶沿均未发现平面交叉或三角形翻折。

2026 年 12 月 14 日，[批量驾驶测试](../../../../experiments/stock-car/garage-test.mjs)以 120 Hz 运行 16 台车和 15 条赛道的 240 种组合。14 条外部路线开启转向和制动辅助后，按住油门可完成无接触计时圈。程序生成的椭圆试车场未开启这项辅助，测试将车速控制在约 44 m/s。每组碰撞演示都触发一次车身接触并结束回放。测试圈速不代表真实车辆性能。
