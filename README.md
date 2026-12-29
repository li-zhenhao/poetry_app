# 诗库

装在自己电脑上的历代诗歌库。从《诗经》到近代，收诗 3650 首、诗人 569 位，每一首都有逐句释义。不联网也能用。

![首页](docs/images/home.png)

## 下载

到 [Releases](https://github.com/li-zhenhao/poetry_app/releases) 下载最新版：

| 系统 | 要求 | 下载哪个文件 | 安装 |
|---|---|---|---|
| Mac | Apple 芯片（M1 及以后），macOS 12 或更新 | `Shiku-版本号-Mac.zip` | 解压后把“诗库”拖进“应用程序” |
| Windows | Windows 10 或 11，64 位 | `Shiku-版本号-Windows-Setup.exe` | 双击安装程序，不需要管理员权限 |

安装包没有购买开发者签名，第一次打开时系统会拦一下：

- **Mac**：先双击一次，再到“系统设置 › 隐私与安全性”，在页面下方点“仍要打开”。
- **Windows**：出现“Windows 已保护你的电脑”时，点“更多信息”，再点“仍要运行”。

## 能做什么

**找诗**　搜索诗句、题目、作者，打拼音首字母也行（`cqmyg` 能找到“床前明月光”）。也可以按朝代、体裁、题材、情感、风格、意象、时令、词牌等筛选，再选两层排序。

![筛选](docs/images/filter.png)

**读诗**　点一行诗，这一行的意思、生僻字读音和典故就在它下面展开；也可以一次展开全诗的逐句释义。

![点一行看释义](docs/images/line.png)

![逐句释义](docs/images/senses.png)

横排、竖排可以随时切换。下方有创作背景和作者介绍，引自古籍的话都注明书名。

![竖排](docs/images/vertical.png)

**收藏和标记**　分收藏夹收藏，给诗句加粗、上色、写批注；喜欢的单句收进“摘句”。

**添加诗歌**　粘贴文字或网址，自动分好正文、释义、背景，并打上标签；每一部分都可以自己改。

**导出**　一键复制整首诗的资料，或者把整个收藏夹导出成文本文件。

## 你的数据

收藏、标记和修改只保存在自己的电脑上，每天自动备份，保留 14 天。更新或卸载程序都不会删掉它们。

- Mac：`~/Library/Application Support/诗库/我的数据/`
- Windows：`%APPDATA%\诗库\我的数据\`

只有两种情况会联网：你粘贴网址抓取诗歌时，以及你自己填了 API 密钥、使用“AI 补全”时。

## 资料来源

- 诗词原文是公有领域作品，据 [chinese-poetry](https://github.com/chinese-poetry/chinese-poetry) 和 [Werneror/Poetry](https://github.com/Werneror/Poetry)（均为 MIT 许可）整理校改。
- 创作背景和点评里的引文出自古籍，注明书名和篇目；没有注明出处的背景、释义和注释由 Claude 协助编写。
- 正文字体是[朱雀仿宋](https://github.com/TrionesType/zhuque)，生僻字用思源宋体，均依 SIL OFL 1.1 授权使用。

第三方代码、数据和字体的许可全文见 [assets/licenses.txt](assets/licenses.txt)。

释义是逐首写的，难免有错。发现哪首不对，欢迎在 [Issues](https://github.com/li-zhenhao/poetry_app/issues) 里指出来。

## 自己编译

需要 Node.js 22 或更新。

```
npm install
npm run build
npx electron app
```

代码结构、数据格式和打包方法见 [开发说明](docs/development.md)。
