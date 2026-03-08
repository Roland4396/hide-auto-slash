# hide-auto-slash (draft)

这是一个**草稿插件**，还未安装到运行环境。

核心行为：
- 不直接修改消息字段；
- 仅自动调用官方斜杠命令：`/unhide` 与 `/hide`；
- 规则：保留最后 `keep_last_n` 条可见，其余隐藏。

当前默认配置（写在 `index.js`）：
- `enabled = true`
- `keep_last_n = 40`
- `debounce_ms = 800`
- `debug = false`

## 说明
- 文件位置：`/home/ubuntu/silllytaven/migration/_drafts/hide-auto-slash`
- 目前只是草稿，不会自动生效。
