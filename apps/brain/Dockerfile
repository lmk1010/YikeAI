FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production BRAIN_HOST=0.0.0.0 BRAIN_PORT=4816
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY --chown=node:node *.js ./
COPY --chown=node:node admin-ui ./admin-ui
USER node:node
EXPOSE 4816
HEALTHCHECK --interval=30s --timeout=4s --start-period=4s CMD ["node","-e","fetch('http://127.0.0.1:4816/healthz',{signal:AbortSignal.timeout(2500)}).then(async r=>{if(!r.ok||(await r.json()).service!=='yike-brain')process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node","server.js"]
