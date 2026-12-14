# ---- build: compile TypeScript ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN MONGOMS_DISABLE_POSTINSTALL=1 npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- run: only production dependencies + compiled code ----
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY public ./public
USER node
EXPOSE 4200
CMD ["node", "dist/index.js"]
