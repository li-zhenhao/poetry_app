# 开发说明

离线的历代诗歌库（Electron + Preact）。从诗经到近代，按朝代、体裁、题材、情感、风格等筛选；点一行诗，意思、生僻词和典故就在那一行旁边。可以收藏、做标记、收新诗、导出。和「诗囊」是两个独立的应用，只是数据文件互相能认。

## 数据分两层
- **诗库原文** `data/base.json`：随程序带来，只读。由 `npm run base` 从下面这些文本生成，约三秒；有对不上的地方会打印警告，应当是零。它不进仓库，`npm run build` 会顺带生成。
- **使用者自己的** `mine.json`：收藏、标记、笔记、改过的内容、自己收的诗。只存和原文不一样的地方，换新版不会丢。位置在 Mac 的 `~/Library/Application Support/诗库/我的数据/`、Windows 的 `%APPDATA%\诗库\我的数据\`，每天留一份备份，保留 14 天。

## 改内容，改这些文件
| 文件 | 写什么 |
|---|---|
| `data/text/db.json` | 原文底本，编号固定，不要改编号 |
| `data/text/fix.txt` | 整首换掉的正文，或新添的诗 |
| `data/text/sub.txt` | 改几个字：`编号 原→新` |
| `data/text/split.txt` | 词从哪里分片：`编号 下一片开头的几个字` |
| `data/text/title.txt`、`forms.txt` | 改题目、小序、体裁 |
| `data/tags/*.txt` | 每首的题材、情感、风格、时令、名气。代号见 `src/core/taxonomy.mjs` |
| `data/notes/*.txt` | 背景、逐句释义、词语典故，格式见下 |
| `data/refs/00.txt`、`01.txt` | 引自古籍的背景（`>`）和点评（`~`），都要注明书名 |
| `data/refs/authors.txt` | 作者介绍末尾的史书原话 |
| `data/authors-*.txt`、`bios.txt` | 作者的字号、生卒、介绍 |

`data/notes` 的格式：

```
@编号
创作背景，一两句
- 第一行诗的意思（和正文的非空行一一对应，行数必须相等）
- 第二行……
*词（拼音，可省） 释义或典故（词要在正文或题目里逐字出现）
~“原话”——评者《出处》
!错字→改字（改正文，/ 代表换行）
```

## 约定
- 作者介绍要短：大诗人两三百字以内，其他三四十字。
- 引用古人的话，必须在古籍里逐字核对过并注明书名，查不到就不写。版权期内的现代注本不整段抄。
- 只收公有领域的正文。
- 没有网络、没有 AI 也要能用全部主要功能；抓网页和 AI 补写只是附加的。
- 界面上不写长篇说明，用简短的灰字提示。

## 代码
- `src/core/`：检索、排序（`sort.mjs`，两层）、自动标签、标记、相近推荐、网页提取、合并导入。纯函数，可以在 Node 里直接测。
- `src/main/`：主进程。`store.mjs` 存取和备份，`fetch-page.mjs` 抓网页，`ai.mjs` 可选的 Claude 补写。
- `src/renderer/`：界面。`Stage.jsx` 是正文和夹注，`Mine.jsx` 是收藏和导出，`AddPoem.jsx` 添加诗歌，`Fill.jsx` 补充资料。
- `data/glossary-*.txt` 是注音用的小字典，改完运行 `node scripts/build-rare.mjs`。
- 图标：改 `assets/icon.svg.html`，再运行 `xvfb-run -a npx electron --no-sandbox scripts/icon.cjs`。

## 命令
```
npm install
npm run build                    # 由 data/ 生成 base.json，再生成 app/
npm run base                     # 只生成 base.json
npx electron app                 # 本机运行
npm test                         # 核心、存储、释义对齐的测试
SHINANG_SRC=诗囊源码目录 npm test   # 加上这个，还会核对诗囊能认导出的文字和数据文件
xvfb-run -a node test/ui.mjs a   # 在真实窗口里走一遍；a、b、c 三段可以同时跑
RCODESIGN=…/rcodesign node build.mjs --mac   # 生成 macOS（Apple 芯片）应用；RCODESIGN 用来在 Linux 上做临时签名
python3 scripts/zip-mac.py release/诗库-darwin-arm64/诗库.app release/Shiku-1.0.0-Mac.zip
npm run win                      # 生成 Windows（64 位）安装程序，要先装 nsis（Ubuntu：apt install nsis，Mac：brew install makensis）
node scripts/licenses.mjs        # 换了依赖以后，重新生成随程序附带的许可说明 assets/licenses.txt
xvfb-run -a -s "-screen 0 1600x1100x24" node scripts/shots.mjs   # 重新截 README 里的图
```
安装包没有签名和公证，第一次打开会被系统拦住，做法见 [README](../README.md)。
