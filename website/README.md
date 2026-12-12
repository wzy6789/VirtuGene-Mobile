# 逢星之境

逢星（VirtuGene）的静态产品官网。正式域名为 [virtugene.com](https://virtugene.com/)，[GitHub Pages](https://wzy6789.github.io/VirtuGene-Mobile/) 提供项目镜像。

## 预览

在项目根目录运行以下命令，然后打开 [本地官网](http://127.0.0.1:4198/)。

```powershell
$env:VG_WEBSITE_PORT='4198'
node scripts/website-preview.mjs
```

## 正式版入口

- `index.html` 共用场景状态。桌面与手机分别加载横竖景别，`pocket.css` 处理紧凑布局和手机触屏横屏。主样式在 `atelier.css`，场景和日常在 `scene.css`、`life.css`。
- `atelier.js` 处理导航、标签、图集、焦点及动态偏好，`scene.js` 处理三个场景的阅读进度。示例在浏览器内运行，无需模型或设备权限。
- `starlight.js` 维护统一动效时钟和指针输入，`crystal.js`、`comet.js` 和 `rain.js` 分别绘制湖面晶翼、鼠标光迹和雨窗。新画面与字形子集在 `assets/astral/`。字体许可证随导出包发布。
- `node scripts/website-export.mjs <空目录>` 只导出首页、说明页、直接引用的静态资源和动态湖景所需的水面图。正式站和 GitHub Pages 使用相对资源路径。
- [设计依据](./DESIGN.md) 记录官网调研、光色、动效与降级规则。
