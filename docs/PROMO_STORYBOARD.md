# Obsidian Prism Desktop 宣传片分镜与重录剪辑指南

本目录存放用于生成 **1920×1080 @ 60fps** 官方宣传片与 README 展示动图的全套自动化工具链，所有中间文件均被根目录 `.gitignore` 自动忽略，不会污染开源源码库。

## 方式 A：Keynote 发布会级确定性渲染引擎（`promo/cinema/`，推荐）

直接调用仓库 `desktop/vendor/` 真实 WebGL2 字符流体、GPU 物理液位瓶与像素宠骨骼驱动舞台（52.30 秒 @ 30fps，124 BPM 合成电子配乐），同步产出 **1920×1080 发布会封面图** 与 **Keynote 成片**：

1. 生成 124 BPM 电子配乐（`48000 Hz` 立体声 `promo/output/keynote-bgm.wav`）：
   ```powershell
   python .\promo\cinema\make-keynote-bgm.py
   ```
2. 通过无头 Edge CDP + FFmpeg 渲染封面与成片 MP4：
   ```powershell
   node .\promo\cinema\render-cinema.mjs
   ```
   - 成片：`promo/output/obsidian-prism-keynote-1080p.mp4`
   - 封面：`promo/output/cover-keynote-1080p.png` 与 `docs/media/cover-keynote.jpg`

---

## 方式 B：40 秒 OBS 实机录屏分镜脚本（`promo/render-promo.ps1`）

| 分段 | 时长 | 镜头内容 | 字幕卡（左上角毛玻璃） |
| :--- | :--- | :--- | :--- |
| **Intro** | `4.0s` | 黑曜石棱镜发光主视觉开场（自动生成） | `把黑曜石棱镜光影，装进整个 Windows` |
| **Clip 1** | `7.5s` | 纯黑桌面平滑移动拖出隐藏壁纸光带 + 多层水波揭幕，文件图标锐利置顶 | `01 · 光带揭幕隐藏壁纸（桌面图标置顶）` |
| **Clip 2** | `6.5s` | 桌面宠物挡住“保存更改”按钮时自动进入 30% 半透幽灵态，按键可直接命中；按住 `Alt` 强制抓取 | `02 · 桌宠遇按键自动半透点穿` |
| **Clip 3** | `6.5s` | 打开应用窗口展示 300Hz 贴边棱镜流光框 + 输入文字绽放微水波 | `03 · 活动窗口流光边框 & 打字微水波` |
| **Clip 4** | `7.0s` | 呼出 `Ctrl + Alt + P` 中文四标签 DIY 控制中心，切换展示设置页与液位瓶 | `04 · 四标签中文控制中心（Ctrl + Alt + P）` |
| **Outro** | `4.5s` | 黑曜石发光收尾 + 快捷键提示 + 上游致谢 `RMvdesi / obsidian-prism` | `GPL-3.0 开源免费` |

## 如何使用你自己的 OBS 录屏替换重剪

如果你后续想用 OBS 亲自录更丰富的高帧率实机画面（比如叠加你喜欢的动漫/黑曜壁纸或浏览器全站毛玻璃演示）：

1. 用 OBS 录制 4 段实机素材并覆盖保存到 `promo\raw\` 下的同名文件（任意宽高比皆可，剪辑脚本会自动等比补黑曜石底边到 `1920×1080`）：
   - `promo\raw\clip1_desktop_reveal.mp4`
   - `promo\raw\clip2_pet_ghost.mp4`
   - `promo\raw\clip3_window_typing.mp4`
   - `promo\raw\clip4_diy_panel.mp4`
2. 在仓库根目录执行以下两条命令即可重新出片与更新 README GIF：
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\promo\make-cards.ps1
   powershell -ExecutionPolicy Bypass -File .\promo\render-promo.ps1
   ```
3. 如想更换配乐，可将任意音频重命名覆盖为 `promo\output\bgm.wav` 后再运行 `promo\render-promo.ps1`。
