# 城市和海港的建筑素材

街区使用 James Ray Cock 为 Poly Haven 制作的两套模块化立面。两套均采用 [Poly Haven 公布的 CC0 许可](https://polyhaven.com/license)，选用 glTF 1K 原件。模型内的相对路径依赖各自的 `textures` 子目录。

| 资产 | 来源 | 用途 |
| --- | --- | --- |
| Modular Factory Facade | [模型页](https://polyhaven.com/a/modular_factory_facade) · [原始文件清单](https://api.polyhaven.com/files/modular_factory_facade) | 砖砌立面、深窗、仓库卷门、装卸口、檐口 |
| Modular Urban Apartments Facade | [模型页](https://polyhaven.com/a/modular_urban_apartments_facade) · [原始文件清单](https://api.polyhaven.com/files/modular_urban_apartments_facade) | 浅灰墙面、窗框、木门、门把、顶檐 |

为两套模型下载了 31 个不同文件，共 34,114,872 字节。下载时按清单逐个核对文件长度和 MD5。要补齐文件，取清单的 `gltf → 1k → gltf` 条目，下载主文件，再按 `include` 中的相对路径放置几何和贴图。工厂窗户有两个材质引用同一张颜色图。源文件保持不变，加载时用 meshoptimizer 简化部分网格，重新设置玻璃反射，并按街道尺度组装和着色。

另复用 APEX 已有的 [Facade 021 A](https://ambientcg.com/view?id=Facade021A) 立面图（[ambientCG CC0](https://docs.ambientcg.com/license/)）和 [Precast Concrete Wall](https://polyhaven.com/a/precast_concrete_wall) 混凝土图（[Poly Haven CC0](https://polyhaven.com/license)）。归属及处理见[模型与环境素材声明](../../../模型与环境素材声明.md)。

城市商铺、室内陈设、办公楼主体、滨海酒店、客运码头、港机和对岸轮廓由 APEX 在三维场景内构建。
