# 一起开发 APEX Racing

想试车可以直接按[启动说明](README.md#在本机启动)运行。遇到问题或想做新功能，先在 [Issues](https://github.com/ericlr1937-cloud/apex-racing/issues) 留下车型、赛道、天气、操作和预期结果。也可以附上截图或短视频。代码合入采用邀请制。

## 接受邀请后

准备 Node.js 22、npm、Python 3 和支持 WebGL 2 的 Chrome。第一次贡献前，检查提交姓名和[公开邮箱](https://github.com/settings/emails)。在自己的目录里克隆一次。

```sh
git clone https://github.com/ericlr1937-cloud/apex-racing.git
cd apex-racing
git config user.email
npm ci
npm run build
npm run preview
```

打开[车库](http://127.0.0.1:18727/APEX.html)，按 G 选车、T 选路线、W 辅助驾驶、M 开声。Ctrl+C 结束预览。改源码后重新构建并刷新页面。

## 两个人怎么分工

1. 在 Issue 里写明谁负责哪些文件、怎样确认改好了。两人要改同一文件时，约好先后顺序。例如一人调 `weather.ts`，另一人调 `drive-sound.ts`，约定由一人接入 `main.ts`。这些文件都在 [experiments/stock-car](experiments/stock-car)。
2. 每件事从最新的 `main` 新建一个分支。下面以调节雨声音量为例。开始前用 `git status` 确认没有夹带上一项工作。

```sh
git switch main
git pull --ff-only
git switch -c feature/rain-volume
```

3. 修改后从仓库根目录运行检查。依赖锁变化时先运行 `npm ci`。

```sh
npm run typecheck
npm run build
npm test
npm run test:city -- --weather
```

4. 只暂存本次修改的文件，检查差异后推送自己的分支。

```sh
git add experiments/stock-car/drive-sound.ts
git diff --cached
git commit -m "降低海湾雨天的车内雨声音量"
git push -u origin HEAD
```

5. [向 main 提交 Pull Request](https://github.com/ericlr1937-cloud/apex-racing/compare)，关联 Issue，写明复现步骤和检查结果。GitHub 自动运行类型检查、构建和测试。浏览器检查在本机运行。等检查通过、仓库所有者审核后再合并。追加提交后需要重新审核。

## 公开前检查

原创程序代码采用 [GPL-3.0-only](LICENSE)。新增模型、纹理或声音时，在 [sources.mjs](experiments/stock-car/sources.mjs) 中注明作者、来源、许可和改动，再构建并核对[素材声明](output/stock-car/模型与环境素材声明.md)。不要提交来源不明的文件、密钥、个人路径、内部审片记录、构建出的 HTML 或整部影片。离线拍片工具可能额外依赖制作机上的片源，试驾和上述测试无需这些文件。
