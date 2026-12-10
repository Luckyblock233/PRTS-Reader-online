# 开发

Node.js 24+、npm、Python 3.10+。运行 `npm ci`、`npm run data:bootstrap`、`npm run dev`。生产校验运行 `npm test`、`python -m unittest discover -s tests -p "test_*.py"` 和 `npm run build`。使用 `npm run preview` 检查完整仓库子路径。

提交 main 自动发布 GitHub Pages。剧情数据由 CI 按 config/data-source.json 重新下载并校验，不提交生成数据。更新快照后笔记仍保留在原快照命名空间，用户应先导出备份。

全站导航在 `src/components/SiteHeader.astro`，页面外壳和文档排版在 `src/layouts/`。阅读界面和干员资料组件分别位于 `src/components/reader/` 和 `src/components/operators/`。阅读交互及其样式在 `src/features/reader/`，目录、场景和搜索各有独立的功能目录。跨页面共用的变量和基础样式在 `src/styles/`。

`npm run data:bootstrap` 复用已校验的 `data/raw/` 发布包，并把转换结果写入 `data/generated/`。旧工作区的 `reader/data/` 仍可作为已有数据读取。立绘工具的本地缓存与报告分别放在 `data/assets/` 和 `data/reports/`。

`npm run format` 支持 Astro 组件。生产构建后运行 `node scripts/check-online.mjs`，检查页面导航、阅读控件、静态数据和部署子路径。

更新 `config/figure-source.json` 的立绘快照后，可用 `python scripts/figures.py --path-list-from <资源仓库路径>` 从对应 Git 目录树重建 `config/figure-paths.txt`。资源仓库可用 `--filter=blob:none` 获取目录树。浏览器使用这份清单定位图片，PNG 仍从固定版本的上游仓库加载。

## 正文人名白名单

在 `config/character-names.txt` 中每行填写一个人名或别名。在行首加 `#` 可停用此写法，例如 `# 格拉尼`。`##` 用于说明，名字后也可以用空格和 `#` 添加备注。重新构建后，白名单中能查到干员资料或历史台词的名字会显示为正文入口。

上游剧情更新通过数据校验后，自动更新工作流会把首次收录的发言名追加到文件末尾，再验证站点构建。同步时会识别已注释的名字，原有顺序和备注会保留。手动同步可在 `npm run data:bootstrap` 后运行 `node scripts/update-character-names.mjs`。

## 界面图像

启动页使用 ImageGen 生成的原创地貌，以 JPEG 随站点发布。字标、网格与进度条由 HTML 和 CSS 渲染，进度事件来自界面和剧情档案的初始化。

`public/visuals/startup-relief.jpg` 的生成提示词如下。

```text
Wide 16:9 cinematic background plate for an original science-fiction lore archive loading UI (image only, no typography at all). Pale ice cyan and fog white, delicate pale gray-blue shadows. A low contrast, softly focused aerial macro photograph of an imagined geological survey relief model, assembled from matte translucent white rectangular cuboids and stepped terrain, cubes of many sizes clustered diagonally along top right and bottom left, with a few enormous out-of-focus cuboids cropped at bottom right. Leave broad soft bright negative space through middle and lower center for a website name and progress bar. Blueprint-like hairline grid, very subtle cyan halftone dots and printed grain fading around edges, gentle mist, high key studio light. Crisp tiny architectural silhouettes giving depth. Brand-new layout and topography. No text, numbers, letters, logos, symbols, progress bars, UI elements, people, buildings styled after real products, black borders or frames. Professional experimental visual design backdrop.
```

`config/scene-source.json` 锁定剧情插图与背景的来源，`config/story-cover-source.json` 保存首页续读卡片用到的剧情档案主题图。更新时可用 Git 的 `--filter=blob:none` 获取目标提交，用 `git ls-tree` 核对 PNG 文件名。构建使用本地索引，站点按需从固定提交读取原图。

泰拉纪年由 `scripts/story_data/chronology.py` 从国服脚本的地点时间标牌和独立日期行生成。人工核对的日期可加到 `config/story-chronology.json`，填写篇章源路径、本篇唯一的匹配原句和日期。年份取自外部年表时附上来源链接。每次重新生成数据都会重新查找原句，匹配唯一后才生成定位。运行 `npm run data:bootstrap` 可从已有剧情包提取纪年并重新导出。
