# 万事屋官方轻应用

这里归档 [万事屋智能体](https://www.wanshiwu-agent.xyz/) 应用集市已经审核上架的官方轻应用。第一批包含 27 款，既有饮水、待办、账务这类日常记录，也有设备工具、乐器和小游戏。应用可以直接使用；需要时，伙伴也可以按应用声明的接口读取或写入数据，例如帮你登记一次饮水、记录行程，或把各应用的信息整理到「今日动态」。应用之间不直接依赖彼此的数据格式。

## 已发布应用

| 分类 | 应用 |
| --- | --- |
| 效率 | [待办清单](apps/todo)、[备忘录](apps/notes)、[今日动态](apps/daily)、[定时任务管理](apps/schedule)、[课程表](apps/timetable)、[日程管理](apps/calendar) |
| 财务资产 | [财务管家](apps/finance)、[资产管理](apps/assets) |
| 健康 | [饮水记录](apps/water)、[用药提醒](apps/medication)、[体重管理](apps/weight)、[成长记录](apps/growth) |
| 生活 | [行程管家](apps/travel)、[收藏馆](apps/collection)、[日出日落](apps/sun)、[倒数日 · 主题版](apps/countdown) |
| 工具 | [随手照亮](apps/flashlight)、[手机状态](apps/phone-status)、[计算器](apps/calculator) |
| 小游戏 | [五子棋](apps/gomoku)、[贪吃蛇](apps/snake)、[打砖块](apps/brick-breaker)、[1024](apps/1024)、[拼装自行车](apps/bicycle-assembly)、[扑腾小鸟](apps/flappy-bird) |
| 趣味互动 | [八音盒](apps/music-box)、[钢琴](apps/piano) |

## 目录和使用

- `apps/<应用>/manifest.json`：集市上的名称、简介、入口、SVG 图标路径、工具声明和适用的数据约定。
- `apps/<应用>/src/`：原样归档的 HTML、CSS、JavaScript 和 SVG。页面入口为清单里的 `entry`。普通浏览器可用于阅读源码或预览不依赖宿主的页面；应用数据、设备工具与定时任务需要万事屋宿主及相应权限。正式体验请从应用集市添加。
- [`release-index.json`](release-index.json)：本批在 2026-12-03 从集市读取的审核版本和制品 SHA-256。哈希针对集市按文件名排序的 JSON 文件映射，不是单个文件或 Git 目录的哈希。

此仓库不含作者的安装实例、用户数据、凭据、生产配置或实验原型。Git 提交也不会自动上架；后续更新在集市重新审核通过后，再归档实际发布的版本。

源码许可证见 [LICENSE](LICENSE)。万事屋的底层开源项目见 [Knot Agent](https://github.com/liz-public/knot-agent)。
