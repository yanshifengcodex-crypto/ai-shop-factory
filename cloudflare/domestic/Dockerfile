FROM node:22-bookworm-slim
WORKDIR /app
COPY cloudflare/worker.mjs cloudflare/customer.mjs cloudflare/goods.mjs cloudflare/ai.mjs cloudflare/versions.mjs cloudflare/growth.mjs cloudflare/cold.mjs cloudflare/commerce.mjs cloudflare/evolution.mjs cloudflare/market.mjs cloudflare/materials.mjs cloudflare/loop-policy.mjs cloudflare/editorial.mjs cloudflare/library.mjs cloudflare/research-ingest.mjs cloudflare/benefits.mjs cloudflare/benefit-agent.mjs cloudflare/discovery.mjs cloudflare/inbox.mjs cloudflare/personal-discovery.mjs cloudflare/support.mjs cloudflare/contributions.mjs ./
COPY cloudflare/public/ ./public/
COPY cloudflare/domestic/server.mjs cloudflare/domestic/sqlite.mjs cloudflare/domestic/model.mjs cloudflare/domestic/private-files.mjs ./domestic/
RUN mkdir -p /app/data && chown node:node /app/data
USER node
ENV HOST=0.0.0.0 PORT=8000 SHOP_DB=/app/data/shop-cn.sqlite3
EXPOSE 8000
CMD ["node","domestic/server.mjs"]
