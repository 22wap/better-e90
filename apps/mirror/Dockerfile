# From the root of the repository: docker build -f apps/mirror/Dockerfile -t e90-mirror .
FROM oven/bun:1.3.14-alpine AS build
WORKDIR /repository
COPY . .
RUN bun install --frozen-lockfile --filter e90-cockpit
RUN bun build apps/mirror/src/main.ts --target bun --outfile /built/main.js

FROM oven/bun:1.3.14-alpine
WORKDIR /app
COPY --from=build /built/main.js /repository/apps/mirror/src/page.html ./
RUN mkdir /data && chown bun:bun /data
USER bun
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4400 MIRROR_DATA=/data
VOLUME /data
EXPOSE 4400
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO /dev/null "http://127.0.0.1:$PORT/health" || exit 1
CMD ["bun", "main.js"]
