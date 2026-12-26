FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json database.mjs ./
COPY scripts/ scripts/
COPY worker/ worker/
COPY drizzle/ drizzle/
RUN npm run build && npm run validate && npm test

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=10000
COPY --chown=node:node --from=build /app/dist/ dist/
COPY --chown=node:node --from=build /app/drizzle/ drizzle/
COPY --chown=node:node package.json server.mjs database.mjs ./
USER node
EXPOSE 10000
CMD ["node", "server.mjs"]
