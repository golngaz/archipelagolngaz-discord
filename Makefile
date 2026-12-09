# Toutes les commandes passent par Docker : rien à installer sur la machine hôte à part Docker.
NODE_IMAGE := node:22-alpine
# Les conteneurs du bot tournent avec l'utilisateur de l'hôte (voir compose.yaml).
export HOST_UID := $(shell id -u)
export HOST_GID := $(shell id -g)
# Dossier de l'hôte qui reçoit le fichier de log bot.log (monté dans le conteneur, voir compose.yaml).
export LOG_DIR ?= /var/log/archipelagolngaz-discord
DOCKER_NODE := docker run --rm -it -v "$(CURDIR)":/app -w /app -u "$$(id -u):$$(id -g)" -e npm_config_cache=/tmp/.npm $(NODE_IMAGE)

.PHONY: help up down logs restart dev npm typecheck logdir

help: ## Affiche cette aide
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

up: logdir ## Construit et lance le bot (production) en arrière-plan
	mkdir -p data
	docker compose up -d --build bot

down: ## Arrête le bot
	docker compose down

logs: ## Suit les logs du bot
	docker compose logs -f bot

restart: logdir ## Reconstruit et relance le bot
	mkdir -p data
	docker compose up -d --build --force-recreate bot

dev: logdir ## Arrête le bot de production puis lance le mode développement (rechargement à chaud)
	mkdir -p data
	docker compose stop bot
	docker compose --profile dev up --build --renew-anon-volumes dev

logdir: ## Crée le dossier des logs (LOG_DIR) pour l'utilisateur courant, avec sudo si nécessaire
	@if [ ! -w "$(LOG_DIR)" ]; then \
		mkdir -p "$(LOG_DIR)" 2>/dev/null || sudo install -d -o "$(HOST_UID)" -g "$(HOST_GID)" "$(LOG_DIR)"; \
	fi

npm: ## Lance une commande npm dans un conteneur, ex. : make npm ARGS="install zod"
	$(DOCKER_NODE) npm $(ARGS)

typecheck: ## Vérifie les types TypeScript
	$(DOCKER_NODE) sh -c "npm ci && npm run typecheck"
