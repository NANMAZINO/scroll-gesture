# Scroll Gesture

English | [한국어](README.ko.md)

A Chromium browser extension for fast right-click mouse gestures (scrolling, navigation, and tab control) plus layout-preserving `Ctrl + wheel` zoom.

## Installation

1. Open your browser's extensions page (`chrome://extensions`).
2. Enable **Developer mode** in the top-right corner.
3. Click **Load unpacked** and select the `scroll-gesture` folder.

## Default Gestures

Hold the right mouse button, drag in the desired direction, and release to trigger an action.

| Gesture | Direction | Default Action |
| --- | --- | --- |
| `↑` | Up | Scroll to top |
| `↓` | Down | Scroll to bottom |
| `←` | Left | Go back |
| `→` | Right | Go forward |
| `↑↓` | Up → Down | Reload |

- **Cancel a gesture**: Change direction a third time or release on an unassigned pattern to cancel without running an action.
- **Native context menu**: A short right-click below the minimum drag distance opens the normal context menu.

## Customizing Gestures

Click the extension icon in the toolbar and open the **Gestures** tab to assign actions to 10 predefined patterns:

- **4 basic directions**: `↑`, `↓`, `←`, `→`
- **6 two-step turns**: `↑↓`, `↓↑`, `↓→`, `↓←`, `↑→`, `↑←`
- **Available actions**
  - Scroll: Scroll to top, Scroll to bottom
  - Navigation: Go back, Go forward, Reload
  - Tabs: Close tab, New tab, Previous tab, Next tab, Duplicate tab
  - Disabled: Turn off a specific pattern
- Use **Reset defaults** to restore the initial mapping. All changes save automatically and apply immediately across open tabs.

## Layout-Preserving Zoom

Zoom in or out around the cursor without triggering page reflow.

- `Ctrl + wheel up/down`: Zoom between 50% and 300% in 10% steps
- `Ctrl + middle-click` or `Ctrl + 0`: Reset immediately to 100%

## General Settings

Adjust behavior from the **General** tab in the popup:

- **Master toggle**: Pause or resume the extension globally from the header switch.
- **Language**: Switch the extension UI and overlay labels between English (default) and Korean.
- **Disable on this site**: Exclude the current site by domain (stored locally only) and remove excluded sites individually.
- **Minimum drag distance**: Set the recognition threshold from `10` to `100px` in `5px` steps.
- **Scroll target**: Scroll the entire page or the nearest scrollable container under the cursor (including Shadow DOM).
- **Gesture visuals**: Toggle the drag trail and center action badge independently.

## Notes

- Extensions cannot run on browser internal pages (`chrome://`, etc.), extension web stores, or local `file://` pages.
- Dragging across an `iframe` boundary may interrupt gesture tracking due to browser event isolation.
