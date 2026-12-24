# 惡臭對決

淫夢語錄迷因問答小遊戲。選派系、跟電腦對手比五題，答越快分越高，最後一題雙倍。

- 線上玩：https://nonverbalster-glitch.github.io/1145141919810-duel/
- 選派系後可以隨機配對、用四位數房號找朋友，或打電腦。
- 題庫在 `questions.js`，每行一題：`[分類, 難度 1-3, 題目, 正解, 錯, 錯, 錯, 解說]`。新題目請加在最後面，選項順序會自動打亂。
- 真人對戰與派系排行在 `net.js`，使用 Firebase 匿名登入與 Realtime Database。
- 安全規則在 `database.rules.json`，改了之後要貼到 Firebase 主控台的 Realtime Database →「規則」並發布才會生效。
- `vendor/` 是未修改程式邏輯的 Firebase JavaScript SDK 10.14.1（Apache License 2.0）。
- 哏的出處是日本成人影片；本遊戲只考語錄、網路文化與相關常識，沒有露骨內容。
- 這是非官方的粉絲作品。
