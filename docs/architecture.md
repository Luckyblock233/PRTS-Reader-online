# 架构

Astro 使用 `src/pages/` 的文件路由生成首页、阅读器、干员资料、秘录和致谢页，GitHub Pages 提供静态文件。页面通过 SiteLayout 共享导航、字体和基础样式。链接统一通过 sitePath 适配仓库 base 路径。

阅读页组合 ChapterLibrary、ReaderRail、ReadingDesk 和 SearchPanel。剧情和干员秘录共用 ReaderRail，筛选与显示设置直接放在侧栏内。交互模块按功能放在 `src/features/`，阅读器样式随阅读页加载。首页统计和来源弹窗在构建时生成，客户端读取本地续读记录并显示篇章名和配图。致谢页使用 DocumentLayout 排版第三方声明，并从 Markdown 标题生成目录。

原首页 `#章节ID/段落下标` 和 `#search` 链接自动转到 `/reader/`。外观脚本按页面实际存在的控件初始化，首页和致谢页也可切换主题。

Python 工具将 `data/raw/` 中经过校验的发布包转换到 `data/generated/`。`scripts/export-static.mjs` 再将公开剧情和搜索索引导出至 `public/data/`，由 Astro 打包到 `dist/` 供 Pages 部署。

章节按需加载，搜索分片延迟加载到 Web Worker，查询只返回当前页结果和全局计数。结果来源信息和上下文从对应章节读取，保留源索引及分支标记。立绘使用固定 Git tree 精确匹配。

浏览器 localStorage 按剧情快照保存阅读位置，单独保存显示设置。首页内容直接写在 src/pages/index.astro 中，由 Astro 构建为静态页面。

catalog.snapshot 仅包含 id（剧情包 SHA-256，用于校验及隔离个人记录）、releaseTag、releaseUrl 和 publishedAt。首页以北京时间显示剧情 Release 的发布时间，来源弹窗显示版本号与发布链接；完整构建来源保留在下载的原始 manifest.json 和 release.json 中。
