# Changelog

dsh-drop-preview 的完整开发历史：每个快照标签对应一次更新，按版本从新到旧排列。

## 0.10.11 — `snapshot-deepseek-vision-recognition`

- 新增：图像识别改为 **DeepSeek `deepseek-v4-flash-vision-exp` 直连**（新增 `POST /dsh-drop-preview/v1/recognize` 宿主路由），不再依赖外挂视觉插件（`@linenxi-ctrl/dsh-vision` 已移除）。
- 新增：完整转录提示词内置（逐字转录图片全部可见文字——代码、报错、UI、文档、表格、日志等，不省略、不概括；描述保持结构化）。
- 改进：识别密钥通过宿主凭据服务解析（`DEEPSEEK_API_KEY`），无需额外配置；请求走 OpenAI 兼容 chat/completions，默认 `max_tokens=4096`。
- 移除：对外挂识图插件 `/api/vision/recognize` 的依赖。

## 0.10.10 — `snapshot-window-title-encoding`

- 修复：窗口枚举强制 UTF-8 输出，中文窗口标题不再乱码。

## 0.10.9 — `snapshot-theme-contrast`

- 修复：将半透明主题色合成为完全不透明的实色背景；主题切换时自动重算。

## 0.10.8 — `snapshot-opaque-backgrounds`

- 修复：所有弹窗强制不透明主题背景（运行时计算主题色 + 实色兜底）。

## 0.10.7 — `snapshot-theme-adaptive`

- 新增：图片查看器、识别进度/结果面板背景跟随当前主题变量。

## 0.10.6 — `snapshot-background-recognition`

- 新增：关闭按钮样式统一；识别进行中关闭弹窗时支持「后台识别 / 中断识别 / 继续识别」。

## 0.10.5 — `snapshot-close-icon-size`

- 修复：关闭按钮从图标回退为文字样式；蓝色「关闭」按钮单独调整字号，避免换行竖排。

## 0.10.4（提交 `5b0a2ee`）

- 修复：关闭图标占按钮 80%（后续回退为文字）。

## 0.10.3（提交 `2725bf6`）

- 修复：关闭图标放大并加粗线条（后续回退为文字）。

## 0.10.2 — `snapshot-close-button-errors`

- 修复：关闭按钮改为图标样式；识图失败输出错误类型（超时/限流/图片模糊/配置错误等）与排查建议。

## 0.10.1 — `snapshot-ui-mode-polish`

- 修复：关闭按钮横向显示、模式菜单不换行；识别模式全局同步，文件盒支持模式切换。

## 0.10.0 — `snapshot-recognition-mode`

- 新增：识别模式切换（完整转录 / 快速摘要）。

## 0.9.1 — `snapshot-vision-content`

- 修复：恢复完整逐字转录提示词；429 限流自动退避重试。

## 0.8.2 — `snapshot-vision-timeout`

- 修复：精简提示词 + 图片降档，识别耗时从 94s 降到 36s；超时放宽到 180s。

## 0.8.1 — `snapshot-recognition-progress`

- 修复：识别进度条等待阶段持续推进并显示已用秒数，不再卡在 92%。

## 0.8.0 — `snapshot-viewer-recognize`

- 新增：图片查看器「识别」按钮（与放大缩小同排）、进度条动画、Markdown 内联图片识别。

## 0.7.0 — `snapshot-box-recognize`

- 新增：文件盒图片一键识别，识别结果生成 Markdown 文本文件（含图片名引用）自动入库；不再自动插入输入框。

## 0.6.1 — `snapshot-vision-fix`

- 修复：识图失败透出真实原因；识图图片压缩；识别超时提升到 120s。

## 0.6.0 — `snapshot-vision-text`

- 新增：截图预览 + 外挂识图，识别文字插入输入框供 DeepSeek 使用（后续改为文本文件入库）。

## 0.5.1 — `snapshot-fix-filebox-toast`

- 修复：修复截图保存文件盒时的假失败提示与列表不刷新问题。

## 0.5.0 — `snapshot-box-compress`

- 新增：大截图自动压缩后存入文件盒；请求持久化存储。

## 0.4.0 — `snapshot-box-thumbs`

- 新增：截图自动存入文件盒；窗口列表缩略图；DPI 感知截图。

## 0.3.0 — `snapshot-smart-screenshot`

- 新增：智能截图（全屏 / 桌面区域框选 / 窗口选择）。

## 0.2.0 — `snapshot-2026-08-16`

- 新增：输入框左侧一键桌面截图按钮（截图作为附件进入输入框）。

## 0.1.4（初始基线）

- 仓库初始化前的既有版本：拖放文件预览、Markdown 渲染、文件盒（IndexedDB）。派生自 MIT 协议的 dsh-paste-input。
