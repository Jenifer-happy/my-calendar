# 我的日历 · Mac 本地版

一款运行在 Apple 芯片 Mac 上的个人台历。左边是照片、双语名言与每日一知，右边是可以翻页的农历月历。日程、随手记和收藏保存在本机。无需开发服务器或 Sider 账号。

## 下载安装

**[下载我的日历 · Mac 版](https://github.com/Jenifer-happy/my-calendar/releases/latest/download/MyCalendar-macOS-arm64.zip)** · [查看版本和校验值](https://github.com/Jenifer-happy/my-calendar/releases/latest)

适用于 M 系列芯片的 Mac，建议使用 macOS 13.3 或更高版本。解压后将「我的日历」拖入「应用程序」并双击打开，无需安装开发工具。分享版的日签照片和邮票联网加载，断网时仍可查看月历、读名言、记日程和随手记。

应用使用本地签名，未经 Apple 公证。首次打开时，macOS 可能提示无法验证开发者。请先确认来源和文件完整性，再参阅 [Apple 的安全打开说明](https://support.apple.com/zh-cn/102445)。

## 使用

- 从「日程」输入「每年农历正月十五看花灯」或「5 月 10 日家庭聚会」。核对识别结果并点击保存。也可点左侧的加号手动添加或填写备注。
- 点选月历上的日期，点击左侧日签下方的「随手记」或按 ⌘I。回车换行，按 ⌘回车或点「记下来」保存。每个公历日期都能记多条想法。月历上的玫红羽毛表示当天有记录，选中那天再打开「随手记」即可查看、修改或删除。想法只保存在本机，与日程分开，导出本地备份时一起带上。
- 点击日签上的「每日一知」阅读解释，按 Esc 关闭。内容按公历月日固定，每年循环，2 月 29 日有单独一条。节气故事放在相应时节附近，具体交节日期以当年的月历为准。
- 366 条知识保存在 `content/knowledge.json`，标题、解释和出处都能离线查看。带箭头的来源可在默认浏览器打开，需联网。构建时只把条目明确列出的原文链接加入 `sources.json`。
- 月历支持上下滚动翻月、方向键选日期。⌘T 回到今天，⌘N 添加日程，⌘F 打开日程，⌘J 打开放假安排，⌘G 打开收藏。
- 点击「文件」菜单的「导出本地备份…」保存 JSON，或「在访达中显示数据文件」。日程、随手记、收藏和更新缓存位于 `~/Library/Application Support/我的日历/journal.json`。修改时保留上一份本地快照，不与 Sider、Apple 日历或「日笺」同步。恢复时先退出程序，另存现有文件，再把备份复制到这个位置并命名为 journal.json。

## 项目说明

`src/` 包含日历界面和日期逻辑，`mac/` 包含原生窗口和文件存储实现。`content/` 保存配图索引、假日和知识数据，`original/captured-days.json` 记录 366 个连续日期对应的 365 张图片，供恢复离线缓存和测试使用。

- 离线使用 330 条双语名言，保留原日期轮换和原署名，未另做引语考证。日程使用本地规则，复杂描述可手动添加。没有账号登录、消息推送或 AI 调用。
- 可缓存 365 张竖版图。沿用原应用的[必应壁纸索引](https://github.com/niumoo/bing-wallpaper)，图像由必应提供，版权归各自权利人。仅供本人使用。在「只看图片」里可查看原索引保留的署名。新图索引通过 jsDelivr 更新，历史或新增照片从 cn.bing.com 获取。断网时可使用同月同日的本地缓存图片。高清原图链接需联网。
- 内置 2020 至 2027 年[中国大陆节假日和调休](https://github.com/NateScarlet/holiday-cn)，可在「放假安排」中手动刷新。后续年份需等新数据发布并联网获取。离线时仅显示已有安排。日程和收藏不上传。
- 农历和节气用 lunar-javascript 在本地计算，避免不同系统日期换算的偏差。参阅香港天文台的[2027 年历表](https://www.hko.gov.hk/tc/gts/time/calendar/pdf/files/2027.pdf)。

## 开发

[图标原稿](mac/CalendarArt.png) 及[生成提示词](mac/CalendarArt.md) 保存在 mac 目录。构建时用 draw-icon.swift 生成访达和程序坞所需的各尺寸图标。

需要 Apple 芯片 Mac、Xcode 命令行工具和 Node.js。构建目标为 macOS 13 及以上。首次从 GitHub 克隆后，在项目目录运行以下命令。

```sh
npm ci --ignore-scripts
bash scripts/restore-photos.sh
npm run build
```

图片缓存不随代码上传。恢复脚本按索引从必应下载图片，可重复运行以补齐缺失文件。如果已有本地缓存，可直接将图片复制到 `content/photos/`。构建与下载版相同的轻量包时，使用干净的代码副本并跳过图片恢复步骤即可。

双击构建生成的 `我的日历.app` 即可使用，也可把它移到 `~/Applications/`。构建使用本地签名，未经公证。换电脑时，请另行迁移个人数据。

## 验证

在本机安装 Chrome，准备好图片缓存并构建后运行以下命令。

```sh
node tests/verify.cjs 我的日历.app/Contents/Resources/web
```

对于不带图片缓存的分享版，运行 `node tests/share.cjs` 验证图片重试和离线记录。

测试使用隔离的临时存储。构建输出在项目目录，安装的程序和用户数据不受影响。构建包使用 React、Lucide、Inter、Cormorant Garamond，许可随应用保留。
