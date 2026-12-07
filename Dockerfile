# syntax=docker/dockerfile:1

# ---- Base commune ----------------------------------------------------------
FROM node:22-alpine AS base
WORKDIR /app

# ---- Dépendances complètes (dev incluses) ----------------------------------
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# ---- Développement : rechargement à chaud avec tsx -------------------------
# Le code est monté par compose ; la copie sert seulement à une image utilisable seule.
FROM deps AS dev
COPY tsconfig.json ./
COPY src ./src
# tsx lancé directement : npm voudrait écrire dans un HOME absent quand compose impose l'uid de l'hôte.
CMD ["node_modules/.bin/tsx", "watch", "src/index.ts"]

# ---- Compilation TypeScript -> JavaScript ----------------------------------
FROM deps AS build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- Production : uniquement le JS compilé et les dépendances runtime ------
FROM base AS prod
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Dossier des données si l'image tourne sans montage ; avec compose, ./data est monté par-dessus
# et le conteneur tourne avec l'uid de l'hôte (voir `user:` dans compose.yaml).
RUN mkdir -p /app/data && chown node:node /app/data
USER node
CMD ["node", "--enable-source-maps", "dist/index.js"]
