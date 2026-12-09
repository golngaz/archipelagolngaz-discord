#!/bin/sh
# Point d'entrée unique du projet : seul Docker est nécessaire (pas de make, pas de Node sur l'hôte).
#
# Avant chaque lancement, prépare les dossiers montés dans le conteneur (./data et le dossier des logs) :
# les crée, les donne à l'utilisateur du conteneur et vérifie qu'il peut y écrire. Ces corrections passent
# par un conteneur root jetable, ce qui contourne les droits particuliers des NAS (ACL Synology…).
#
# Variables (environnement, sinon fichier .env, sinon valeur par défaut) :
#   HOST_UID / HOST_GID  utilisateur du conteneur ; par défaut celui qui lance le script (celui derrière sudo, le cas échéant)
#   LOG_DIR              dossier de l'hôte qui reçoit bot.log ; par défaut /var/log/archipelagolngaz-discord
set -eu

cd "$(dirname "$0")/.."

NODE_IMAGE=node:22-alpine

usage() {
	cat <<'EOF'
Usage : bin/console.sh <commande>

  up          Prépare les dossiers, construit et lance le bot en arrière-plan
  restart     Prépare les dossiers, reconstruit et relance le bot
  down        Arrête le bot
  logs        Suit les logs du bot
  fix-perms   Prépare seulement les dossiers data et logs (création, propriétaire, droits)
  dev         Arrête le bot puis le lance en mode développement (rechargement à chaud)
  typecheck   Vérifie les types TypeScript
  npm <args>  Lance une commande npm dans un conteneur, ex. : bin/console.sh npm install zod
EOF
}

die() {
	echo "❌ $*" >&2
	exit 1
}

# Valeur d'une variable : environnement, sinon .env, sinon vide.
setting() {
	eval "value=\${$1:-}"
	if [ -z "$value" ] && [ -f .env ]; then
		value=$(sed -n "s/^$1=//p" .env | tail -n 1 | tr -d "\"'\r")
	fi
	printf '%s' "$value"
}

# `docker compose` (v2) ou, à défaut, `docker-compose` (v1, encore fréquent sur les NAS).
compose() {
	if docker compose version >/dev/null 2>&1; then
		docker compose "$@"
	elif command -v docker-compose >/dev/null 2>&1; then
		docker-compose "$@"
	else
		die "Docker Compose est introuvable."
	fi
}

load_settings() {
	command -v docker >/dev/null 2>&1 || die "Docker est introuvable."
	docker info >/dev/null 2>&1 || die "Docker ne répond pas : est-il lancé, et as-tu le droit de l'utiliser (sinon : sudo bin/console.sh …) ?"

	# Lancé avec sudo : on garde l'utilisateur d'origine plutôt que root.
	default_uid=${SUDO_UID:-$(id -u)}
	default_gid=${SUDO_GID:-$(id -g)}
	HOST_UID=$(setting HOST_UID)
	HOST_GID=$(setting HOST_GID)
	LOG_DIR=$(setting LOG_DIR)
	HOST_UID=${HOST_UID:-$default_uid}
	HOST_GID=${HOST_GID:-$default_gid}
	LOG_DIR=${LOG_DIR:-/var/log/archipelagolngaz-discord}
	# Lues par compose.yaml (`user:` et montage des logs).
	export HOST_UID HOST_GID LOG_DIR
}

# Vrai si l'utilisateur du conteneur peut écrire dans le dossier.
can_write() {
	docker run --rm -u "$HOST_UID:$HOST_GID" -v "$1":/target "$NODE_IMAGE" \
		sh -c 'touch /target/.write-test && rm /target/.write-test' >/dev/null 2>&1
}

# Exécute une commande en root sur le dossier, via un conteneur jetable (Docker crée le dossier s'il manque).
as_root() {
	dir=$1
	shift
	docker run --rm -u 0:0 -v "$dir":/target "$NODE_IMAGE" sh -c "$*" >/dev/null
}

# Rend un dossier utilisable par le conteneur : propriétaire, puis droits, puis en dernier recours ouvert à tous.
prepare_dir() {
	dir=$1
	if can_write "$dir"; then
		return
	fi
	echo "🔧 Correction des droits de $dir pour l'utilisateur $HOST_UID:$HOST_GID…"
	as_root "$dir" "chown -R $HOST_UID:$HOST_GID /target && chmod -R u+rwX /target"
	if can_write "$dir"; then
		return
	fi
	# Certains NAS ignorent le propriétaire (ACL) : seuls des droits ouverts à tous fonctionnent.
	echo "⚠️  Le propriétaire ne suffit pas (ACL du NAS ?) : droits ouverts à tous sur $dir."
	as_root "$dir" "chmod -R a+rwX /target"
	can_write "$dir" || die "Impossible de rendre $dir modifiable par le conteneur."
}

prepare() {
	load_settings
	mkdir -p data
	prepare_dir "$PWD/data"
	prepare_dir "$LOG_DIR"
}

# Un terminal interactif seulement s'il y en a un (sinon `docker run -t` échoue, ex. en tâche planifiée).
node_run() {
	tty_flag=""
	[ -t 0 ] && [ -t 1 ] && tty_flag="-it"
	# shellcheck disable=SC2086
	docker run --rm $tty_flag -v "$PWD":/app -w /app -u "$(id -u):$(id -g)" -e npm_config_cache=/tmp/.npm "$NODE_IMAGE" "$@"
}

command=${1:-help}
[ $# -gt 0 ] && shift

case "$command" in
up)
	prepare
	compose up -d --build bot
	;;
restart)
	prepare
	compose up -d --build --force-recreate bot
	;;
down)
	load_settings
	compose down
	;;
logs)
	load_settings
	compose logs -f bot
	;;
fix-perms)
	prepare
	echo "✅ Dossiers prêts : $PWD/data et $LOG_DIR (utilisateur $HOST_UID:$HOST_GID)."
	;;
dev)
	prepare
	compose stop bot
	compose --profile dev up --build --renew-anon-volumes dev
	;;
typecheck)
	load_settings
	node_run sh -c "npm ci && npm run typecheck"
	;;
npm)
	load_settings
	node_run npm "$@"
	;;
help | -h | --help)
	usage
	;;
*)
	usage >&2
	exit 1
	;;
esac
