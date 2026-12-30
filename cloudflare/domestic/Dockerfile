FROM node:22-bookworm-slim
WORKDIR /app
COPY cloudflare/chatgpt-collection.mjs cloudflare/chatgpt-catalogs.mjs cloudflare/learn-sources.mjs cloudflare/awesome.mjs cloudflare/handbook-archive.mjs cloudflare/handbook.mjs cloudflare/experience-enrichment.mjs cloudflare/autonomous-publication.mjs cloudflare/experience-presentation.mjs cloudflare/freebie-radar.mjs cloudflare/worker.mjs cloudflare/http.mjs cloudflare/operator-auth.mjs cloudflare/agent-credentials.mjs cloudflare/knowledge-pool.mjs cloudflare/public-routes.mjs cloudflare/research-public.mjs cloudflare/practice-metrics.mjs cloudflare/research-routes.mjs cloudflare/admin-routes.mjs cloudflare/project-routes.mjs cloudflare/wechat-auth.mjs cloudflare/wechat-phone.mjs cloudflare/pilot.mjs cloudflare/scheduled-maintenance.mjs cloudflare/site-domain.mjs cloudflare/benefits.mjs cloudflare/customer.mjs cloudflare/goods.mjs cloudflare/ai.mjs cloudflare/versions.mjs cloudflare/growth.mjs cloudflare/cold.mjs cloudflare/commerce.mjs cloudflare/evolution.mjs cloudflare/market.mjs cloudflare/materials.mjs cloudflare/loop-policy.mjs cloudflare/editorial.mjs cloudflare/editorial-revisions.mjs cloudflare/library.mjs cloudflare/supabase-files.mjs cloudflare/research-ingest.mjs cloudflare/content-ops.mjs cloudflare/content-oidc.mjs cloudflare/daily-intel.mjs cloudflare/skill-inbox.mjs cloudflare/reviewed-skill-release.mjs cloudflare/material-inbox.mjs cloudflare/material-bundled.mjs cloudflare/publisher-pdf-pull.mjs ./
COPY cloudflare/public/ ./public/
COPY cloudflare/domestic/server.mjs cloudflare/domestic/sqlite.mjs cloudflare/domestic/model.mjs cloudflare/domestic/private-files.mjs ./domestic/
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV HOST=0.0.0.0 PORT=8000 SHOP_DB=/app/data/shop-cn.sqlite3
EXPOSE 8000
CMD ["node","domestic/server.mjs"]
