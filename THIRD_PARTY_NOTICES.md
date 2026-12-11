# 致谢与权利说明

感谢以下开源项目、作者与社区资料的维护者，为泰拉纪事的阅读体验提供支持。

## 界面与默认正文字体

感谢 Celestial Phineas 和 Project Wêlai 开发「未来荧黑」（Glow Sans SC）。本站界面与默认剧情正文使用 v0.93 简体普宽版，常规和粗体两个字重均取自官方发行包，经字符子集化后以 WOFF2 随站点分发，采用 SIL Open Font License 1.1。[字体项目](https://github.com/welai/glow-sans) · [官方发行版](https://github.com/welai/glow-sans/releases/tag/v0.93) · [版权与许可原文](https://github.com/welai/glow-sans/blob/v0.93/OFL.txt)

## 阅读字体

感谢 [LXGW / 霞鹜文楷 Lite](https://github.com/lxgw/LxgwWenKai-Lite) 和 [The Klee Project Authors](https://github.com/fontworks-fonts/Klee)。阅读器内附未经修改的 LXGW WenKai Lite Regular v1.530，可在阅读设置中选用，采用 SIL Open Font License 1.1。

仓库保留完整的 [字体许可与版权声明](https://github.com/Luckyblock233/PRTS-Reader-online/blob/main/public/assets/fonts/OFL.txt) 和 [发行文件信息](https://github.com/Luckyblock233/PRTS-Reader-online/blob/main/public/assets/fonts/source.json)。字体未改名、未子集化、未以 MIT 重新许可。

## 首页字标

感谢 [The Oxanium Project Authors](https://github.com/sevmeyer/oxanium) 提供 Oxanium。首页使用官方发布的 Oxanium Bold 拉丁字母 WOFF2，采用 SIL Open Font License 1.1。完整版权与许可声明随站点保存在 `assets/fonts/OFL-Oxanium.txt`。

## 界面图标

感谢 [Lucide](https://lucide.dev/) 提供的 SVG 图标。本站使用 `@lucide/astro` 1.87.0，在构建时生成所需图标，采用 ISC 许可；其中源自 Feather 的图标遵循 MIT 许可。完整版权与许可声明随站点保存在 `licenses/lucide.txt`，并可在 [Lucide 许可文件](https://github.com/lucide-icons/lucide/blob/main/LICENSE) 中查看。

## 剧情数据与转换工具

感谢上游数据适配源 [3aKHP/arknights-data-pipeline](https://github.com/3aKHP/arknights-data-pipeline)，本项目读取其 Release 中的 `manifest.json` 与 `zh_CN.zip` 构建。其流水线使用的 ASTR 来源由发布清单记录。

感谢 [050644zf/ASTR-Script](https://github.com/050644zf/ASTR-Script) 提供的剧情脚本转换工作。阅读器展示数据流水线发布的转换结果，具体使用版本以各次发布清单为准。

## 角色立绘、剧情插图与背景

感谢 [ArknightsAssets/ArknightsAssets2](https://github.com/ArknightsAssets/ArknightsAssets2) 的资源整理。AVG 立绘按需从固定资源提交读取，详见 [立绘来源记录](https://github.com/Luckyblock233/PRTS-Reader-online/blob/main/config/figure-source.json)。

首页干员卡片从同一资源仓库的固定提交读取原始立绘，页面按轮廓呈现上半身。 [首页干员立绘来源](https://github.com/Luckyblock233/PRTS-Reader-online/blob/main/config/operator-portrait-source.json)

剧情插图和背景使用该仓库固定提交中的 AVG 资源，按脚本引用加载。资源提交和文件名记录在 [剧情图片来源](https://github.com/Luckyblock233/PRTS-Reader-online/blob/main/config/scene-source.json)。

## 社区参考

感谢 PRTS Wiki 编辑者整理的社区资料。本站提供 [PRTS 泰拉年表](https://prts.wiki/w/泰拉年表) 和 [PRTS Wiki 首页](https://prts.wiki/w/首页) 作为外部参考链接，不复制或再许可 Wiki 正文。

首页最近实装列表和标签排序使用的国服干员实装日期整理自 PRTS Wiki《干员上线时间一览》，按本项目干员 ID 保存。`config/operator-release-dates.json` 记录日期快照和来源页面修订号。日期资料采用 CC BY-NC-SA 4.0 许可。 [上线时间表](https://prts.wiki/w/干员实装时间) · [许可条款](https://creativecommons.org/licenses/by-nc-sa/4.0/)

感谢项目泰拉文库（Terra Library），本项目的的章节目录与图文阅读交互参考了该项目的设计。 [访问 Terra Library](https://terra-library.pages.dev/)

## 权利说明

本项目的应用代码采用 [MIT 许可](https://github.com/Luckyblock233/PRTS-Reader-online/blob/main/LICENSE)，该许可不改变以下第三方内容的许可或权利归属。

- 游戏文本、图片、音频和相关角色等内容的权利归原权利人所有。第三方下载或缓存仓库的代码许可不等于游戏素材许可。
- 源码仓库不提交剧情发布包、生成的剧情全文、图片缓存或个人笔记。在线站点的发布构建包含用于阅读的剧情数据，剧情图片从上游资源按需加载。使用、下载或再分发第三方内容时，应遵守其适用的许可与使用条件。
- 应用代码的 MIT 许可不授予游戏文本、图片、音频、角色或 Wiki 内容的额外使用权。字体单独遵循 SIL Open Font License 1.1。

本项目为非官方阅读工具，不代表游戏官方或数据源维护者；列出来源与致谢不表示获得其背书。
