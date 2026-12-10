<div align="center">

<img src="icons/icon-128.png" width="72" height="72" alt="Scroll Gesture icon" />

# Scroll Gesture

**Fast right-click mouse gestures and layout-preserving zoom for Chromium browsers.**

![Manifest V3](https://img.shields.io/badge/Manifest-V3-1557b0?style=flat-square)
![Version](https://img.shields.io/badge/Version-1.1.0-2d6a4f?style=flat-square)
![Permissions](https://img.shields.io/badge/Permissions-storage%20only-495057?style=flat-square)
![Languages](https://img.shields.io/badge/UI-EN%20%7C%20KO%20%7C%20JA%20%7C%20ZH%20%7C%20ES%20%7C%20DE-6c757d?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0f766e?style=flat-square)

**English** | [한국어](README.ko.md) | [日本語](README.ja.md) | [简体中文](README.zh-CN.md) | [Español](README.es.md) | [Deutsch](README.de.md)

</div>

---

## Highlights

- **Right-click gestures**: Scroll, navigate history, and manage tabs with 10 customizable gesture patterns.
- **Layout-preserving zoom**: Smooth `Ctrl + wheel` cursor zoom (50% to 300%) without triggering page reflow.
- **Instant auto-save**: Every change in the popup saves automatically and applies across open tabs right away.
- **Minimal footprint**: Zero external dependencies, `storage`-only permission, and no network requests.

## Installation

1. Download `scroll-gesture.zip` from the [latest Release](https://github.com/NANMAZINO/scroll-gesture/releases/latest) and extract it (contains only the extension runtime files), or clone this repository:
   ```bash
   git clone https://github.com/NANMAZINO/scroll-gesture.git
   ```
2. Open `chrome://extensions` in Chrome, Edge, Brave, or another Chromium browser.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder (or the cloned `scroll-gesture` folder).

## Default Gestures

Hold the right mouse button, drag in the desired direction, and release to run an action.

| Gesture | Direction | Default Action |
| :---: | --- | --- |
| <kbd>↑</kbd> | Up | Scroll to top |
| <kbd>↓</kbd> | Down | Scroll to bottom |
| <kbd>←</kbd> | Left | Go back |
| <kbd>→</kbd> | Right | Go forward |
| <kbd>↑↓</kbd> | Up then Down | Reload |

> [!TIP]
> - **Cancel a gesture**: Change direction a second time (3rd direction) or release on an unassigned pattern to cancel without running an action.
> - **Native context menu**: A short right-click below the minimum drag distance (default `30px`) opens the normal context menu.

## Customizing Gestures

Click the extension icon in the toolbar and open the **Gestures** tab to map any of the 10 predefined patterns:

- **4 basic directions**: <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd>
- **6 two-step turns**: <kbd>↑↓</kbd> <kbd>↓↑</kbd> <kbd>↓→</kbd> <kbd>↓←</kbd> <kbd>↑→</kbd> <kbd>↑←</kbd>

| Category | Available Actions |
| --- | --- |
| **Scroll** | Scroll to top, Scroll to bottom |
| **Navigation** | Go back, Go forward, Reload |
| **Tabs** | Close tab, New tab, Previous tab, Next tab, Duplicate tab |
| **Other** | Disabled (turn off a specific pattern) |

Use **Reset defaults** to restore the initial mapping. All changes save automatically and apply immediately across open tabs.

## Layout-Preserving Zoom

Zoom in or out around the cursor without breaking responsive page layouts.

| Shortcut | Action |
| --- | --- |
| <kbd>Ctrl</kbd> + <kbd>Wheel Up / Down</kbd> | Zoom between 50% and 300% in 10% steps |
| <kbd>Ctrl</kbd> + <kbd>Middle Click</kbd> | Reset immediately to 100% |
| <kbd>Ctrl</kbd> + <kbd>0</kbd> | Reset immediately to 100% |

## General Settings

Configure behavior from the **General** tab in the popup:

| Setting | Description |
| --- | --- |
| **Master toggle** | Pause or resume the extension globally from the header switch |
| **Language** | Auto-detects the browser language by default (falls back to English), or choose manually from English, Korean, Japanese, Simplified Chinese, Spanish, and German |
| **Disable on this site** | Exclude the current domain locally and remove excluded sites individually |
| **Minimum drag distance** | Adjust gesture recognition threshold from `10` to `100px` in `5px` steps (default `30px`) |
| **Scroll target** | Scroll the entire page or the nearest scrollable container under the cursor (including Shadow DOM) |
| **Ctrl + wheel zoom** | Toggle layout-preserving cursor zoom on or off |
| **Gesture visuals** | Toggle the drag trail and center action badge independently |

## Privacy & Permissions

- **Storage only**: Uses only the `storage` permission to save preferences in `chrome.storage.local`.
- **No network calls**: Contains zero analytics, telemetry, external requests, or dynamic code execution (`eval` / `new Function`).
- **HTTP/HTTPS scope**: Content scripts run only on `http://*/*` and `https://*/*` pages.

## Development & Testing

Requires Node.js 18+ (no external packages needed):

```bash
node --test tests/*.test.js
```

The test suite verifies the gesture engine, popup UI, integration flows, property invariants, and static MV3 security policies.

> [!NOTE]
> - Browser extensions cannot run on internal pages (`chrome://`, `edge://`), extension web stores, or local `file://` pages.
> - Dragging across an `iframe` boundary may interrupt gesture tracking due to browser event isolation.

## License

Licensed under the [MIT License](LICENSE).
