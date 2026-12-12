# 致谢与权利说明

感谢以下开源项目、作者与社区资料的维护者，为泰拉纪事的阅读体验提供支持。

## 界面与默认正文字体

感谢 Google、Adobe 和 Noto CJK 字体项目的贡献者。泰拉纪事使用 Noto Serif SC（Noto 宋体）排印中文界面和角色名。主标题和发言人使用 Black 字重，剧情正文默认使用 Medium 字重。本站将简体中文可变字体制作为 WOFF2 子集，按 SIL Open Font License 1.1 分发。完整许可随站点保存在 `assets/fonts/OFL-NotoSerifSC.txt`。[字体来源](https://github.com/google/fonts/tree/main/ofl/notoserifsc) · [版权与许可原文](https://github.com/google/fonts/blob/main/ofl/notoserifsc/OFL.txt)

## 可选阅读字体

感谢以下字体的设计者和维护者。读者可以在阅读设置中切换正文字体，发言人和正文中可点击的角色名始终使用 Noto 宋体。

- **得意黑**（Smiley Sans）由 atelierAnchor 设计。本站使用 [v2.0.1 发行包](https://github.com/atelier-anchor/smiley-sans/releases/tag/v2.0.1) 中的原版网页字体。[SIL Open Font License 1.1](https://github.com/atelier-anchor/smiley-sans/blob/main/LICENSE)
- **汇文明朝**由特里王制作，感谢 bosswnx 修正中文标点的宽度与位置。本站采用[符号修正版](https://github.com/bosswnx/huiwenmincho-improved)，并制作为 WOFF2 子集。[CC0 1.0](https://github.com/bosswnx/huiwenmincho-improved/blob/main/LICENSE)
- **香萃打字机体**由香萃（Miiiller）基于思源宋体制作。本站采用 [W40 字重](https://github.com/Miiiller/Xiangcui-Dazijiti)，将原字体转换为 WOFF2 格式。[SIL Open Font License 1.1](https://github.com/Miiiller/Xiangcui-Dazijiti/blob/main/License)

三款字体的许可原文随站点保存在 `assets/fonts/` 目录下，文件名分别为 `OFL-SmileySans.txt`、`CC0-HuiwenMincho.txt` 和 `OFL-XiangcuiDazijiti.txt`。

## 首页字标与章节编号

感谢 Natanael Gama 和 The Cinzel Project Authors。首页的「TERRA RECORDS」字标和目录中的章节编号采用 Cinzel Bold。本站从可变字体中提取粗体字重，以 WOFF2 格式按 SIL Open Font License 1.1 分发。完整许可随站点保存在 `assets/fonts/OFL-Cinzel.txt`。[字体项目](https://github.com/NDISCOVER/Cinzel) · [版权与许可原文](https://github.com/google/fonts/blob/main/ofl/cinzel/OFL.txt)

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
- 源码仓库不提交剧情发布包、生成的剧情全文、图片缓存或个人阅读记录。在线站点的发布构建包含用于阅读的剧情数据，剧情图片从上游资源按需加载。使用、下载或再分发第三方内容时，应遵守其适用的许可与使用条件。
- 应用代码的 MIT 许可不授予游戏文本、图片、音频、角色或 Wiki 内容的额外使用权。汇文明朝采用 CC0 1.0，其余随站点分发的字体遵循 SIL Open Font License 1.1。

本项目为非官方阅读工具，不代表游戏官方或数据源维护者；列出来源与致谢不表示获得其背书。
