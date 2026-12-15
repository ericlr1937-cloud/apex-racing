# APEX Racing

浏览器里的 3D 车库、驾驶和赛车影片工具。当前为课堂演示版，收录 16 辆车及 16 条路线，支持中英文。可试驾 1975 年 911 Turbo，观看上海站的多车发车与赛事回放，或拍摄三条路的平行剪辑。

![海湾大道 · 红色 911 与滨水观景轮](output/stock-car/APEX-Harbour-Drive.jpg)

[看驾驶舱](output/stock-car/APEX-Harbour-Cockpit.jpg) · [浏览一圈](output/stock-car/APEX-Harbour-Lap.jpg) · [911 近景对照](output/stock-car/APEX-911-Finish-compare.jpg) · [三地分镜](output/stock-car/APEX-Three-Lines.jpg) · [上海站发车灯对照](output/stock-car/APEX-Shanghai-Grandstand-compare.jpg)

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

这是独立的私有演示项目。第三方素材分别保留原作者、许可和使用条件，项目与制造商、车队或赛事组织方没有隶属关系。公开发行前需逐项复核模型、赛事标记、涂装及录音的权利。
