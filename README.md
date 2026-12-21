# GamePlatform

泛用多人联机桌游平台 + 个人博客系统。  
使用 FastAPI + WebSocket + Vue 3 构建，游戏逻辑以插件形式接入，框架本身不感知任何游戏细节。

> **本仓库**：[https://github.com/dyazzvlue/Boardgame_platform](https://github.com/dyazzvlue/Boardgame_platform)

桌游规则来源：https://andyventure.com/boardgame/

---

## 功能特性

- **多游戏支持**：游戏以插件形式注册，框架透传通信，零侵入游戏逻辑
- **Vue 3 前端**：SPA 架构，Vite 构建，组件化游戏渲染器
- **Per-Player State**：每个玩家只看到自己可见的信息（角色、手牌等）
- **博客系统**：内置 Markdown 博客，支持分类、标签、置顶
- **博客正文预渲染**：FastAPI 输出可直接阅读的文章 HTML，Vue 接管交互，支持文章元信息和站点地图
- **管理后台**：文章 CRUD、分类管理，session 认证
- **房间系统**：6 位房间码 + 可选密码，支持多人同时游玩
- **观战模式**：任意人数观战，实时同步游戏状态
- **断线恢复**：默认保留座位 30 秒，自动重连恢复状态，超时后由 AI 接管
- **满员自动开始**：房间满员后倒计时自动开始

---

## 快速开始

### 环境要求

- Python >= 3.10
- Node.js 22.12+（22.x）或 24+，推荐使用 `frontend/.nvmrc` 固定的 LTS 版本
- Git

### 一键部署

部署脚本根据 `tools/games.conf` 自动克隆或更新七个游戏仓库，游戏目录与平台目录同级。只更新驼铃拉力赛和文字麻将时，可在平台目录运行 `bash tools/fetch-games.sh camel_rally word_mahjong`。

```bash
git clone https://github.com/dyazzvlue/Boardgame_platform.git gameplatform
cd gameplatform
bash tools/deploy.sh
```

### 手动安装

```bash
# 1. Python 环境
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# 2. 拉取游戏 repo
bash tools/fetch-games.sh

# 3. 构建前端
cd frontend
npm ci
npm run build
cd ..

# 4. 初始化数据库
python -m framework init-db
python -m framework create-admin

# 5. 启动
bash tools/start.sh --public
```

访问 `http://<IP>:8000` 即可使用。

### 开发模式

```bash
# 终端 1：后端（热重载）
source .venv/bin/activate
bash tools/start.sh --public --reload

# 终端 2：前端（HMR）
cd frontend
npm run dev
```

前端开发服务器（通常 `http://localhost:5173`）会代理 API/WebSocket 到后端。

### 独立本地演示

准备好 Python 依赖和前端构建后，运行 `python tools/serve-local-demo.py`，
默认在 `http://127.0.0.1:8000` 提供带示例文章的独立持久化演示库。
密码随机生成并保存在本机，不提交数据或凭证。完整操作和可移植 VS Code 任务示例见
[本地演示指南](skill/local-demo.md)。

### 回归验证

```bash
pip install -r requirements.txt -e '.[test]'
cd frontend && npm ci && npm run build && cd ..
bash tools/test-startup.sh
```

测试使用临时数据库，不写入现有博客数据。可通过 `PYTHON=/path/to/venv/bin/python`
为启动和验证脚本指定解释器。七个游戏目录必须与平台一起更新；旧适配器不支持新的包隔离。

浏览器回归（需先激活已安装测试依赖的 Python 虚拟环境）：

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

浏览器测试自动启动仅本地监听的临时服务，使用独立数据库和测试账号，
不会连接线上服务或复用已有端口。

博客生产部署应设置 `PUBLIC_BASE_URL=https://你的域名`，用于 canonical、分享元信息和
`/sitemap.xml`。预渲染由现有 Python 服务完成，不需要额外运行 Node.js 服务。
Markdown 在服务端和浏览器端均清洗 HTML；脚本、事件属性和危险链接不会作为可执行内容输出。
首页、分类、文章页在禁用 JavaScript 时仍可阅读；Vue 复用首屏数据，后续导航再请求 API。
页面包含 description、canonical、Open Graph、Twitter 和文章结构化数据；切换到游戏或后台会清除文章元信息。
封面预留显示尺寸，列表与正文图片延迟加载、异步解码，文章首屏封面优先加载。
发布、编辑、删除、撤回立即读取数据库生效，不必重建前端；HTML 与站点地图不缓存。
未配置 `PUBLIC_BASE_URL` 时页面仍可用，但站点地图返回 503，避免将请求 Host 当作正式域名。

---

## 项目结构

```
gameplatform/
├── framework/
│   ├── server.py           FastAPI 入口（REST + WebSocket + SPA）
│   ├── room.py             房间管理
│   ├── net_bridge.py       WebSocket 通信桥
│   ├── cli.py              CLI 命令（init-db / create-admin）
│   ├── core/               抽象接口（base_game, base_bridge, protocol）
│   ├── db/                 SQLite 数据库
│   ├── auth/               session 认证
│   ├── blog/               博客 API
│   ├── games/              游戏插件注册
│   └── static/dist/        前端构建输出
├── frontend/               Vue 3 前端源码
├── tools/
│   ├── deploy.sh           一键部署脚本
│   ├── start.sh            启动服务器
│   ├── dev.sh              开发模式
│   ├── fetch-games.sh      拉取游戏 repo
│   └── games.conf          游戏注册配置
├── skill/                  开发参考文档
├── pyproject.toml          Python 包配置
└── requirements.txt        锁定版本依赖
```

---

## 接入游戏列表

| 游戏 | game_id | 人数 | 仓库 |
|------|---------|------|------|
| 马尼拉 | `manila` | 3–5 | [Boardgame_manila](https://github.com/dyazzvlue/Boardgame_manila) |
| 阿瓦隆 | `avalon` | 5–10 | [Boardgame_Avalon](https://github.com/dyazzvlue/Boardgame_Avalon) |
| 印加宝藏 | `incan_gold` | 3–8 | [Boardgame_IncanGold](https://github.com/dyazzvlue/Boardgame_IncanGold) |
| 掼蛋 | `guandan` | 4 | [Boardgame_guandan](https://github.com/dyazzvlue/Boardgame_guandan) |
| 变换卡牌 | `transcard` | 3–6 | [Boardgame_transfercard](https://github.com/dyazzvlue/Boardgame_transfercard) |
| 驼铃拉力赛 | `camel_rally` | 2–6 | [Boardgame_CamelRally](https://github.com/dyazzvlue/Boardgame_CamelRally) |
| 文字麻将 | `word_mahjong` | 4 | [Boardgame_WordMahjong](https://github.com/dyazzvlue/Boardgame_WordMahjong) |

---

## 网页版规则核查

以七个同级游戏目录的本地规则为准。公开资料用于标出版本差异，不表示平台实现了对应出版版或赛事版的全部规则。

| 游戏 | 已核查和修正 | 保留的版本选择或边界 |
| --- | --- | --- |
| 驼铃拉力赛 | `camel_rally`，2 至 6 人。四段预测、驼队叠乘、顺风加速、每段回放。 | 原创计分规则，预测前二得分，独中加分。 |
| 文字麻将 | `word_mahjong`，4 人。顺序组词、碰词锁定、拆词、共识和自动胡牌。 | 参考[文字麻将](https://text-mahjong.com/)的汉字玩法，使用独立本地词库。AI 每局至多提出一次新词，不含拼音模式。 |
| 阿瓦隆 | 好人只能成功；五次组队否决只结算一次；派西维尔的候选按座位排列；修正投票、候选和任务结果显示。 | 5 至 10 人，7 人起第 4 轮需两张失败牌；按本地规则核对，未取得可靠的外部版本正文。 |
| 掼蛋 | 上局头游队定级；顺子按自然顺序比较；逢人配不能代王；进最高非逢人配牌，还牌不得原样退回。 | 保留双下升 3 级、到 A 即胜、4 至 8 张炸弹、直接接风和还牌不超过 10 的本地玩法。与 [Pagat](https://www.pagat.com/climbing/guan_dan.html) 记载的过 A、接风时机、双贡及首出规则不同。无低点牌时用其余最小牌还贡。提示只展示部分候选。 |
| 印加宝藏 | 未翻开的神器不跨轮；牌堆耗尽时仍在探索的玩家同时返回；显示结算排名。 | 与 [BGA](https://en.boardgamearena.com/doc/Gamehelpincangold) 的先翻牌再决策、按带回神器顺序计分不同。本地先决定去留，已翻开的基础牌不回收，神器按加入轮次定分。 |
| 马尼拉 | 最低买价 5；三艘船起点各 0 至 5、合计 9；保险可部署；领航支持正负步数；未被劫持的船恰到终点进港，被劫持船等待目的地选择。 | [公开版](https://www.ultraboardgames.com/manila/game-rules.php) 分开判定第二轮登船、第三轮劫货。本地按第二轮被劫持的船延续到第三轮处理。领航沿用引擎和公开版的第三次掷骰前行动，与本地文档的骰后描述不同。 |
| 转牌 | 对齐摸牌、抽人、换牌、出牌；J 只从刚抽到的牌保留 0 至 1 张，原手牌不能代替；同点三张 3 分、四张 5 分。 | 按项目自定义规则与配置核对。出完后先结算效果，仍为空才不补牌。当前引擎允许放弃出牌，无效牌型也会消耗本次行动，区别于规则中必须完成一次行动的表述。 |

上线须同步更新平台前端和七个游戏目录，尤其是马尼拉的 `start_sum`、`max_position`、`buy_prices`，掼蛋的 `allowed_uids` 和转牌的 `limit`。在独立环境构建后，从前端目录执行 `npm run test:e2e -- game.spec.js`，覆盖小屏、桌面、触摸选择、实际开局、刷新与离房。浏览器覆盖的是关键操作，并非每个分支的完整真人对局。

## 开发文档

详细开发文档位于 `skill/` 目录：

| 文件 | 内容 |
|------|------|
| [architecture.md](skill/architecture.md) | 框架架构、模块职责、线程模型 |
| [protocol.md](skill/protocol.md) | WebSocket 消息协议完整参考 |
| [add-game.md](skill/add-game.md) | 接入新游戏的完整清单 |
| [frontend.md](skill/frontend.md) | Vue 前端开发规范 |
| [deploy.md](skill/deploy.md) | 生产部署指南 |
| [debugging.md](skill/debugging.md) | 常见问题排查 |
| [optimization-opt_dev0.md](skill/optimization-opt_dev0.md) | 本次三批优化、六仓库实现提交对应关系、验收结果与部署注意事项 |
| [local-demo.md](skill/local-demo.md) | 独立本地演示、随机账号、数据持久化及 VS Code 任务配置 |

---

## 部署

详见 [skill/deploy.md](skill/deploy.md) 或直接运行：

```bash
bash tools/deploy.sh
```

脚本支持选项：
- `--dev` — 开发模式（跳过 Nginx/systemd）
- `--skip-nginx` — 不生成 Nginx 配置
- `--skip-systemd` — 不生成 systemd 服务文件

---

## License

MIT
