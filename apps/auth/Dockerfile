FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production AUTH_HOST=0.0.0.0 AUTH_PORT=4815 AUTH_DATA_DIR=/data
RUN install -d -m 0700 -o node -g node /data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node store.js mysql-store.js configured-store.js server.js admin.js ./
USER node:node
# 4817 为内网管理接口，仅在设置 AUTH_INTERNAL_TOKEN_FILE 时监听；不发布到宿主
EXPOSE 4815 4817
HEALTHCHECK --interval=30s --timeout=4s --start-period=4s CMD ["node","-e","fetch('http://127.0.0.1:4815/healthz',{signal:AbortSignal.timeout(2500)}).then(async r=>{if(!r.ok||(await r.json()).service!=='yike-auth')process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
