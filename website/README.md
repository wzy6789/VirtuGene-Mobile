# 逢星之境

逢星（VirtuGene）的静态产品官网。正式域名为 [virtugene.com](https://virtugene.com/)，[GitHub Pages](https://wzy6789.github.io/VirtuGene-Mobile/) 提供项目镜像。

## 预览

在项目根目录运行以下命令，然后打开 [本地官网](http://127.0.0.1:4198/)。

```powershell
$env:VG_WEBSITE_PORT='4198'
node scripts/website-preview.mjs
```

## 正式版入口

- `index.html` 共用场景状态。桌面与手机分别加载横竖景别，`pocket.css` 处理紧凑布局和手机触屏横屏。主样式在 `atelier.css`，角色设定、雨夜与日常分别在 `encounter.css`、`scene.css`、`life.css`。
- `atelier.js` 处理导航、标签、原画查看、焦点及动态偏好，`scene.js` 处理三个场景的阅读进度。`encounter.js` 将两种关系和三种性格映射到问候与聊天，并支持字幕字号、更正记忆、待办与可见范围等示例。状态只在页面内使用，不请求模型、麦克风或应用数据。
- `starlight.js` 维护统一动效时钟和指针输入，`crystal.js`、`comet.js` 和 `rain.js` 分别绘制湖面晶翼、鼠标光迹和雨窗。水晶鸢尾的金轨和高光由 `prism.js` 绘制。湖畔原画与中文字形子集在 `assets/astral/`，星遥头像、水晶鸢尾和故事插画在 `assets/encounter/`。字体许可证随导出包发布。
- `node scripts/website-export.mjs <空目录>` 只导出首页、说明页、直接引用的静态资源和动态湖景所需的水面图。正式站和 GitHub Pages 使用相对资源路径。
- 旧链接 `#gallery` 与 `#character` 打开角色设定。点水晶球或故事插画可浏览原画。公开包不包含实机图和安装包。
- [设计依据](./DESIGN.md) 记录官网调研、光色、动效与降级规则。
