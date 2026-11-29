FROM node:22-alpine3.24 AS build
WORKDIR /app
RUN apk upgrade --no-cache && apk add --no-cache python3 build-base linux-headers pkgconf cairo-dev pango-dev libjpeg-turbo-dev giflib-dev librsvg-dev
COPY package*.json ./
# v13 ships N-API prebuilds; explicitly compile the bundled SQLite in this stage.
RUN npm ci --ignore-scripts \
  && npm_config_build_from_source=true npm rebuild canvas \
  && gyp="$(npm root -g)/npm/node_modules/node-gyp/bin/node-gyp.js" \
  && (cd node_modules/better-sqlite3 && node "$gyp" rebuild --release --force_build=1) \
  && test -f node_modules/better-sqlite3/build/Release/better_sqlite3.node \
  && rm -rf node_modules/better-sqlite3/prebuilds
COPY tsconfig.json ./
COPY src ./src
RUN npm run build && find dist -name '*.test.js' -delete && npm prune --omit=dev --ignore-scripts

FROM node:22-alpine3.24 AS runtime
WORKDIR /app
ENV NODE_ENV=production CONFIG_PATH=/app/config.yml XDG_CACHE_HOME=/tmp/nodechirp-cache
RUN apk upgrade --no-cache && apk add --no-cache cairo pango libjpeg-turbo giflib librsvg font-dejavu font-noto ca-certificates
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json LICENSE NOTICE ./
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /opt/yarn* \
  && rm -f /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /usr/local/bin/pnpm /usr/local/bin/pnpx \
  && mkdir -p /app/data && chown node:node /app/data
USER node
EXPOSE 3000
CMD ["node", "dist/app.js"]
