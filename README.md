# APEX Racing

浏览器里的 3D 车库、驾驶和赛车影片工具。当前为课堂演示版，收录 16 辆车及 16 条路线，支持中英文。可试驾 1975 年 911 Turbo，观看上海站的多车发车与赛事回放，或拍摄跨场景短片。

[在本机启动](#在本机启动) · [一起开发](CONTRIBUTING.md) · [报告问题](https://github.com/ericlr1937-cloud/apex-racing/issues) · [代码与素材许可](#协作与许可)

![海湾大道 · 红色 911 与滨水观景轮](output/stock-car/APEX-Harbour-Drive.jpg)

[看驾驶舱](output/stock-car/APEX-Harbour-Cockpit.jpg) · [浏览一圈](output/stock-car/APEX-Harbour-Lap.jpg) · [911 近景对照](output/stock-car/APEX-911-Finish-compare.jpg) · [三地分镜](output/stock-car/APEX-Three-Lines.jpg) · [上海站发车灯对照](output/stock-car/APEX-Shanghai-Grandstand-compare.jpg)

## 短片《骤雨》与海湾试驾

红色 911 的车灯切到黄色 458，镜头从海上转到观众身旁。蓝色 M4 在海湾完成超越，驶入巴黎风格的雨街。全片 89 秒，36 镜。[看分镜](output/stock-car/APEX-Crosswind.jpg) · [拍摄和混音](experiments/stock-car/README.md) · [素材声明](output/stock-car/模型与环境素材声明.md)

启动本地预览后，可从[海湾晴天](http://127.0.0.1:18727/APEX.html?track=quays&car=458&paint=%23ffbb09&drive=1&view=chase&lang=zh&weather=dynamic)或[雨中的 M4](http://127.0.0.1:18727/APEX.html?track=quays&car=m4&paint=%234585ad&drive=1&view=chase&lang=zh&weather=dynamic&weatherTime=23)开始。在海湾大道按 B，阵雨之后可选动态天气。天气每分钟循环一次，改变能见度、照明、水面、路面积水和飞溅，轮胎抓地力沿用原设定。

## 短片《远行》

从上海站的 20 辆赛车出发，红色 911 穿过海湾和巴黎风格的石板街。镜头在山道上跟着四驱车，从车后斜向升高，再穿过夕阳回到一号弯。全片 89 秒，35 个镜头，可选弦乐或电子配乐。[查看全片分镜](output/stock-car/APEX-Grand-Tour.jpg) · [本机拍摄与混音](experiments/stock-car/README.md) · [素材声明](output/stock-car/模型与环境素材声明.md)

## 短片《逐光》

20 辆方程式赛车在上海主直道发车。镜头贴近迈凯伦的前轮，切到老街的红色 911，再沿柱廊驶向海湾。从越野车冲上山脊，到迎着夕阳回到一号弯，最后跟着并排冲刺的两辆赛车升上看台。全片 72 秒，30 个镜头。[本机拍摄与混音步骤](experiments/stock-car/README.md) · [素材和录音来源](output/stock-car/模型与环境素材声明.md)

![《逐光》发车、老街、海湾、山脊和傍晚的赛车群](output/stock-car/APEX-Chasing-Light.jpg)

## 短片《穿光》

镜头掠过山路上的越野车，迎着夕阳飞去。第 15 秒，阳光铺满画面。镜头从同一轮太阳拉开，上海主直道的看台和迈凯伦逐渐显现。[查看拍摄步骤和参考影片](experiments/stock-car/README.md)

![《穿光》从山路的夕阳进入上海主直道](output/stock-car/APEX-Through-the-Sun.jpg)

## 短片《回环》

[查看拍摄步骤](experiments/stock-car/README.md) · [放大分镜](output/stock-car/APEX-Full-Circle.jpg)

从迈凯伦的右前轮切到老街上的 911，镜头掠过车顶，落到山路上扬起沙尘的四驱车旁。再借后轮转动回到上海主直道。全片 20 秒，在本地用 Three.js 逐帧拍摄。

![《回环》从赛道进入窄巷，穿过山路后回到主直道](output/stock-car/APEX-Full-Circle.jpg)

## 在本机启动

使用 Node.js 22、npm、Python 3 和支持 WebGL 2 的 Chrome。首次运行从项目根目录执行以下命令。

```sh
npm ci
npm run build
npm run preview
```

打开[车库](http://127.0.0.1:18727/APEX.html)、[911 海湾大道](http://127.0.0.1:18727/APEX.html?car=930&track=quays&drive=1&view=chase&weather=sunset&paint=%23B71213&livery=plain&quality=high&adaptive=on&lang=zh&edition=25)或[上海站实时短片](http://127.0.0.1:18727/APEX.html?replay=film25&quality=high&adaptive=on&lang=zh&weather=sunset&edition=25)。按住 W 辅助驾驶，按 C 切换机位，H 隐藏界面，M 打开声音。车库中按 T 选择路线、G 选择车辆。预览只监听本机，在服务终端按 Ctrl+C 结束。也可双击构建后的 `output/stock-car/APEX-Garage.html` 离线使用。

## 检查

```sh
npm run typecheck
npm test
npm run test:city
```

先构建再测试。最后一项通过 Playwright 启动本机 Chrome，检查离线切换和驾驶。要在网页中检查完整一圈，保持预览服务运行，在另一个终端执行 `node experiments/stock-car/harbour-test.cjs --lap`。

## 文件与素材

- [《入巷》九格分镜](output/stock-car/APEX-Into-the-Lane.jpg)和[切点前后四帧](output/stock-car/APEX-Into-the-Lane-Cut.jpg)展示了从上海站的迈凯伦前轮接到老街红色 911 的镜头。小巷是为这段影片单独搭建的布景。
- [开发记录与影片制作步骤](experiments/stock-car/README.md)收录《入巷》12 秒短片、上海站 48 秒回放与《三条路》18 秒成片的重建方法。生成的 HTML、大型影片、旧版对照图和压缩包只留在演示机，历史链接可能指向这些本地文件。
- [操作说明](output/stock-car/车库说明.md)和[模型、环境、录音署名](output/stock-car/模型与环境素材声明.md)随素材保存。更新素材清单请改 [sources.mjs](experiments/stock-car/sources.mjs)，重新运行构建。
- [路线资料](output/stock-car/assets/routes/README.md)记录 14 条外部路线和原始资料来源。海湾大道和椭圆试车场由项目设计。上海和滨水街区的建筑为视觉近似。短片中的城市道路和山路是独立的拍摄场景。

## 协作与许可

欢迎试驾、派生项目和通过 [Issues](https://github.com/ericlr1937-cloud/apex-racing/issues) 反馈问题。想一起开发，可以在 Issue 里说说打算改什么。目前本仓库的 Pull Request 采用邀请制，受邀后请按[协作指南](CONTRIBUTING.md)新建分支，由仓库所有者审核后合入 `main`。

APEX 原创程序代码采用 [GNU GPL 第 3 版](LICENSE)（`GPL-3.0-only`）。分发经修改的程序时，请保留许可和版权声明，注明修改，并按 GPLv3 提供相应的源代码。贡献到本仓库的原创代码同样按此许可提交。程序按现状提供，不附带担保。

模型、纹理、声音、路线数据、字体和第三方代码各自保留原有许可。复用前请查看[素材声明](output/stock-car/模型与环境素材声明.md)、[赛道数据说明](output/stock-car/assets/routes/README.md)和[第三方库许可](experiments/stock-car/vendor/mp4-muxer-LICENSE.txt)，遵守署名和相同方式共享等适用条件。Focus、Ford FR4、Veneno 和 LF Tiger 的上游记录未列出具体 CC 版本。项目与制造商、车队和赛事组织方没有隶属关系，品牌、商标及赛事标识的权利归相应权利人所有。
