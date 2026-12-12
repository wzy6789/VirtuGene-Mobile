# 逢星之境

逢星（VirtuGene）的静态产品官网。正式域名为 [virtugene.com](https://virtugene.com/)，[GitHub Pages](https://wzy6789.github.io/VirtuGene-Mobile/) 提供项目镜像。

## 预览

在项目根目录运行以下命令，然后打开 [本地官网](http://127.0.0.1:4198/)。

```powershell
$env:VG_WEBSITE_PORT='4198'
node scripts/website-preview.mjs
```

## 正式版入口

- `index.html` 和 `atelier.js` 维护导航、记忆关联、原图查看和动态偏好。`scene.js` 处理三种预写场景与阅读进度。样式分为全局、场景、记忆、日常和紧凑布局，详情见 [设计依据](./DESIGN.md)。
- `starlight.js` 统一管理指针与时间。`crystal.js` 从数学曲面绘制首页光带，`comet.js` 绘制指针反馈，`nocturne.js` 绘制月窗与书印，`orbit.js` 管理日常区的轨道。两端共享交互状态。
- `assets/hall/ribbon.webp` 是曲面的静态降级帧，`assets/hall/song.woff2` 是官网字形子集。字形与现有字标的许可证随导出包发布。
- 在仓库根目录运行 `node scripts/website-export.mjs <空目录>` 以构建发布包。正式站和 GitHub Pages 使用同一份相对路径静态文件。网页不请求麦克风或模型服务。
