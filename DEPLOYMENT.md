# 外快现行部署

当前使用已有 Cloudflare Worker `ai-shop-factory`、D1 与现有域名 https://aiwaik.cn ，主线 main、构建根目录 cloudflare。不要自动创建替代数据库或新服务，不更换密钥、不修改账户绑定。具体 Cloudflare 配置参见 [cloudflare/README.md](cloudflare/README.md)。

国内容器为同一 Node.js 22 Worker 的 SQLite 适配，根目录运行 `docker build -f cloudflare/domestic/Dockerfile -t waikuai-cn .`。持久卷 /app/data，端口8000，独立配置参见 cloudflare/domestic/.env.example；正式暴露前核验 HTTPS 反代、认证、数据库及私有文件权限。国内三网真机验收仍未完成。

主线 Git 集成部署后以双域名 /health 精确 ui_release、匿名公开路由、真实正文及图片、现有账户和资料功能回执确认；严格经营门与产品上线分别报告。不得因为上新内容而重新部署应用。

原根目录 Python Dockerfile 与 V1.0-RC1 应用已退役。若需要检查旧本地运行或历史 SQLite，可从 Git 固定旧提交恢复；不删除任何外部服务或用户数据。未核验所有外部旧部署是否仍存，旧环境应先备份、确认后再迁移。
