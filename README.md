# 8th Wall Canine AR Demo

此目录基于 [TakashiYoshinaga/8thwall-template](https://github.com/TakashiYoshinaga/8thwall-template)，使用本地随项目提供的 MIT 版 8th Wall Engine 做图像追踪，并显示 `model.glb`。

## 运行

双击 `启动AR服务器.cmd`。脚本会在一个可用的 localhost 端口启动静态服务器并自动打开浏览器。首次进入时允许摄像头权限，然后将镜头对准页面中的“打开识别图”。

摄像头 API 只能在 `localhost` 或 HTTPS 下使用，因此不要直接双击 `index.html`。部署到手机时必须使用 HTTPS。

结束时关闭服务器窗口并按 Ctrl+C，或双击 `关闭AR服务器.cmd`。

## 模型摆放设置

点击主页面右下角的“模型设置”进入二级页面。页面会同时显示识别卡片与模型，可以拖动空白区域旋转观察视角，并通过滑块调整模型相对卡片的 X/Y/Z 位置、大小和三个旋转轴。

点击“保存并应用”后，设置保存在当前浏览器的 `localStorage` 中，返回 AR 页面即会生效。设置不会修改 `model.glb`，换设备、换浏览器或清理网站数据后需要重新设置。

## 当前资源

- `model.glb`：复制自 `../mindar-ar-demo/model.glb`。
- `card.png`：原始宽幅识别图，复制自 MindAR demo。
- `card-8thwall.png`：保留原图内容并补成 4:3 的 960×720 版本，用于当前 8th Wall 目标。
- `image-targets/card.json` 及 `card_*`：由 8th Wall Image Target CLI 生成的追踪数据。
- `external/xr/`：模板内置的 8th Wall Engine、许可证和第三方声明，请勿在发布时遗漏。

页面从 jsDelivr 加载 Three.js r128 和同版本 GLTFLoader；8th Wall Engine 与目标追踪代码均为本地文件。

## 更换识别图

更换图片后必须重新生成追踪数据，因为 MindAR 的 `.mind` 文件和 8th Wall 的目标 JSON 不兼容。模型不需要重新训练。

1. 准备一张至少 640×480 的 4:3 横图；细节和对比越丰富，追踪越稳定。
2. 双击 `生成识别图数据.cmd`。第一次运行会从 npm 安装官方 CLI 及 Windows 图像依赖。
3. 按提示输入图片路径，选择 `flat`，选择默认裁剪或自定义横向 4:3 裁剪。
4. 输出目录填 `image-targets`，目标名称填一个新名称，例如 `new-card`。
5. 将 `js/app.js` 顶部的 `TARGET_JSON` 改成新 JSON 路径，并把 `index.html` 的“打开识别图”链接改成新图片。

CLI 默认不覆盖同名文件。若要沿用 `card` 这个名称，请先备份并移走旧的 `image-targets/card*` 文件。

## 技术限制

当前开源 MIT 构建支持图像目标追踪，不包含 World Tracking / SLAM。`js/app.js` 中的 `disableWorldTracking: true` 必须保留。
