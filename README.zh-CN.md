<div align="center">

<img src="icons/icon-128.png" width="72" height="72" alt="Scroll Gesture 图标" />

# Scroll Gesture

**支持右键鼠标手势与保持布局缩放的 Chromium 浏览器扩展**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-1557b0?style=flat-square)
![Version](https://img.shields.io/badge/Version-1.1.0-2d6a4f?style=flat-square)
![Permissions](https://img.shields.io/badge/Permissions-storage%20only-495057?style=flat-square)
![Languages](https://img.shields.io/badge/UI-EN%20%7C%20KO%20%7C%20JA%20%7C%20ZH%20%7C%20ES%20%7C%20DE-6c757d?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0f766e?style=flat-square)

[English](README.md) | [한국어](README.ko.md) | [日本語](README.ja.md) | **简体中文** | [Español](README.es.md) | [Deutsch](README.de.md)

</div>

---

## 核心特性

- **右键鼠标手势**：支持 10 种可自定义手势轨迹，快速完成滚动、页面导航与标签页管理。
- **保持布局缩放**：使用 `Ctrl + 滚轮` 围绕光标平滑缩放（50% 至 300%），不破坏页面排版。
- **即时自动保存**：弹窗中的所有修改都会自动保存，并立即同步到已打开的标签页。
- **轻量且隐私安全**：零外部依赖，仅申请 `storage` 权限，无任何网络请求。

## 安装方法

1. 从 [最新 Release](https://github.com/NANMAZINO/scroll-gesture/releases/latest) 下载仅包含扩展运行文件的 `scroll-gesture.zip` 并解压，或克隆本仓库：
   ```bash
   git clone https://github.com/NANMAZINO/scroll-gesture.git
   ```
2. 在 Chrome、Edge、Brave 等 Chromium 浏览器中打开 `chrome://extensions`。
3. 打开右上角的 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择解压后的文件夹（或克隆得到的 `scroll-gesture` 文件夹）。

## 默认手势

按住鼠标右键向指定方向拖动并松开即可触发操作。

| 手势 | 方向 | 默认操作 |
| :---: | --- | --- |
| <kbd>↑</kbd> | 上 | 滚动到顶部 |
| <kbd>↓</kbd> | 下 | 滚动到底部 |
| <kbd>←</kbd> | 左 | 后退 |
| <kbd>→</kbd> | 右 | 前进 |
| <kbd>↑↓</kbd> | 上 → 下 | 刷新 |

> [!TIP]
> - **取消手势**：拖动过程中第二次改变方向（第 3 个方向），或在未分配操作的轨迹上松开即可取消执行。
> - **原生右键菜单**：短按右键（低于最小拖动距离，默认 `30px`）会正常打开浏览器右键菜单。

## 自定义手势

点击工具栏扩展图标并切换到 **手势** 标签页，可为 10 种预设手势分配操作：

- **基础 4 方向**：<kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
- **6 种折返手势**：<kbd>↑↓</kbd> <kbd>↓↑</kbd> <kbd>↓→</kbd> <kbd>↓←</kbd> <kbd>↑→</kbd> <kbd>↑←</kbd>

| 分类 | 可选操作 |
| --- | --- |
| **滚动** | 滚动到顶部、滚动到底部 |
| **导航** | 后退、前进、刷新 |
| **标签页** | 关闭标签页、新建标签页、上一个标签页、下一个标签页、复制标签页 |
| **其他** | 禁用（关闭单个手势） |

点击右上角 **恢复默认** 可重置为初始配置。所有修改均自动保存并立即生效。

## 保持布局缩放

在不触发页面重排的情况下围绕光标位置缩放视图。

| 快捷键 | 操作 |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>滚轮上 / 下</kbd> | 在 50% 至 300% 之间按 10% 步长缩放 |
| <kbd>Ctrl</kbd> + <kbd>中键点击</kbd> | 立即重置为 100% |
| <kbd>Ctrl</kbd> + <kbd>0</kbd> | 立即重置为 100% |

## 常规设置

在弹窗的 **常规** 标签页中可调整以下选项：

| 设置项 | 说明 |
| --- | --- |
| **全局开关** | 通过顶部右侧开关随时暂停或恢复扩展功能 |
| **语言** | 默认自动检测浏览器语言（不支持时回退至英语），也可手动切换英语、韩语、日语、简体中文、西班牙语、德语 |
| **在此网站禁用** | 按域名在本地排除当前网站，并可从排除列表中逐项移除 |
| **最小拖动距离** | 设置手势识别阈值，范围 `10–100px`，步长 `5px`（默认 `30px`） |
| **滚动目标** | 选择滚动整个页面或光标下最近的可滚动容器（支持 Shadow DOM） |
| **Ctrl + 滚轮缩放** | 开启或关闭保持布局的光标缩放功能 |
| **手势视觉反馈** | 分别控制拖动轨迹线与屏幕中央操作徽章的显示 |

## 隐私与权限

- **仅需存储权限**：仅声明 `storage` 权限，所有配置保存在本地 `chrome.storage.local`。
- **零网络请求**：不包含统计分析、遥测、外部请求或动态代码执行（`eval` / `new Function`）。
- **作用域受限**：内容脚本仅运行于 `http://*/*` 和 `https://*/*` 页面。

## 开发与测试

无需安装第三方依赖，使用 Node.js 18+ 即可运行测试套件：

```bash
node --test tests/*.test.js
```

测试套件涵盖手势引擎、弹窗 UI、集成流程、属性不变量以及 MV3 静态安全策略。

> [!NOTE]
> - 浏览器扩展无法在内部页面（`chrome://`、`edge://`）、扩展商店或本地 `file://` 页面运行。
> - 拖动跨越 `iframe` 边界时，受浏览器事件隔离机制影响，手势跟踪可能会中断。

## 许可证

基于 [MIT License](LICENSE) 开源。
