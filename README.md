# dsh-drop-preview

DeepSeek Harness Web UI 插件：把文件**拖入页面任意位置**，先弹出**全屏预览**
（图片以 data URL 方式大图显示；Markdown 文件会**完整渲染**——标题、列表、
代码块、表格、链接，以及 `![]()` 图片引用会从拖入的文件集合中解析出来真正
显示；普通文本 / 代码内联预览，文本上限 50 万字符 / 1MB 字节），确认后文件被
复制进当前会话工作区的附件目录（`.dsh/tmp/attachments/`），并把附件路径块
插入输入框随消息发送给 AI。

> Markdown 里的相对路径图片（如 `images/x.png`）需要把**图片所在文件夹连同
> md 文件一起拖入**才能显示；如果拖入集合里没有，插件会**自动在会话工作区
> （含子目录、最多 3 层）中按文件名搜索**，找到即显示，实在找不到才标注
> “图片未找到”。预览中的图片（含 Markdown 内图片）**点击可放大/缩小/旋转/
> 拖拽平移/复位**，滚轮也能缩放。

输入框上方提供原生 dock 的 **📁 文件盒**：拖入的文件可一键「存入文件盒」
（保存在浏览器 IndexedDB，刷新页面后仍在），卡片带图片缩略图，随时点击文件
即可再次全屏预览，也可以从文件盒直接「发送给 AI」。

派生自 MIT 协议的 [dsh-paste-input](https://github.com/lhh010/dsh-paste-input)，
在其基础上新增“拖入即预览”环节，保留 Ctrl+V 粘贴、回形针选择文件/文件夹、
气泡附件 chip 折叠与设置页用量统计等原有能力。

## 安装

```sh
dsh plugin --profile web add C:\Users\Administrator\dsh-plugins\dsh-drop-preview
```

重启 `dsh web` 并硬刷新浏览器页面。

## 使用

1. 从资源管理器把文件 / 文件夹拖到 DSH Web 页面任意位置。
2. 全屏预览面板中查看图片大图或文本内容。
3. 点击 **发送给 AI**：文件进入附件队列（输入框上方显示 📎 chip），
   消息发送时文件复制到会话工作区附件目录，路径随消息前置给模型。
4. 或点击 **存入文件盒**：文件保存到输入框上方的文件盒（带缩略图卡片），
   随时点开预览 / 发送给 AI。

## 桌面截图

输入框左侧新增 **📷 桌面截图** 按钮：点击后立即捕获当前桌面（Windows 走
PowerShell + System.Drawing，macOS 走 screencapture，Linux 走 ImageMagick
import），截图自动作为附件加入输入框，随消息发送后 AI 可以查看（配合
识图模型可让模型直接描述屏幕内容）。

> 注意：截图发生在 dsh web 服务所在会话，请从你的桌面会话启动 `dsh web`，
> 否则服务可能拿不到交互式桌面的截图句柄。

## License

MIT（含 dsh-paste-input / dsh-multimedia-webui-input 派生声明）
