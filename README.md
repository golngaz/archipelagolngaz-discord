# archipelagolngaz-discord

Bot Discord qui enregistre les runs d'un serveur [Archipelago](https://archipelago.gg) (randomizer multiworld) et permet de les consulter depuis Discord : emplacement des items, locations restantes, progression de chaque joueur.

Écrit en TypeScript avec [discord.js](https://discord.js.org) et [archipelago.js](https://github.com/ArchipelagoMW/archipelago.js). Seul Docker est nécessaire pour le faire tourner.

## Commandes

| Commande                                  | Description                                                                | Permission       |
| ----------------------------------------- | -------------------------------------------------------------------------- | ---------------- |
| `/connect <address> <slot> [password]`    | Configure le serveur (`hôte:port`) et enregistre la run en cours.          | Gérer le serveur |
| `/set <run>`                              | Bascule sur le serveur d'une run enregistrée et en fait la run par défaut. | Gérer le serveur |
| `/remove <run>`                           | Supprime une run enregistrée (refusé si elle est en ligne).                | Gérer le serveur |
| `/status`                                 | Indique si le serveur est en ligne et quelle run il héberge.               | Tout le monde    |
| `/ip`                                     | Affiche l'adresse (`hôte:port`) du serveur configuré, pour s'y connecter.  | Tout le monde    |
| `/runs`                                   | Liste les runs enregistrées et leur seed.                                  | Tout le monde    |
| `/items <player> [search] [run] [public]` | Items destinés au joueur : où ils se trouvent et s'ils ont été trouvés.    | Tout le monde    |
| `/locations <player> [search] [run]`      | Locations du monde du joueur : cochées ou non, et ce qu'elles contiennent. | Tout le monde    |
| `/progress [run]`                         | Progression de chaque joueur (locations cochées, objectif atteint).        | Tout le monde    |

- Le slot passé à `/connect` sert uniquement à l'authentification ; les autres joueurs sont découverts automatiquement.
- Sans option `run`, les commandes portent sur la run en ligne, ou à défaut sur la run par défaut (la dernière vue en ligne, ou celle choisie avec `/set`).
- L'option `search` accepte une recherche approximative ; les options `player` et `run` proposent l'autocomplétion.
- Les réponses de `/items` et `/locations`, qui révèlent le contenu des locations, ne sont visibles que par l'auteur de la commande ; avec `public: True`, `/items` répond à tout le salon.

> **Remarque :** pour lire les données d'un joueur, le bot se connecte en spectateur sur son slot ; le serveur Archipelago annonce alors son arrivée et son départ à tous les joueurs.

## Installation

### 1. Créer l'application Discord

1. Sur le [portail développeur Discord](https://discord.com/developers/applications), créer une application.
2. Onglet **Bot** : *Reset Token*, puis copier le token.
3. Onglet **OAuth2 → URL Generator** : scopes `bot` et `applications.commands`, permissions *View Channels*, *Send Messages* et *Embed Links*. Ouvrir l'URL générée pour inviter le bot.

Aucun *privileged intent* n'est nécessaire.

### 2. Configurer

```bash
cp .env.example .env
```

| Variable           | Obligatoire | Description                                                                                          |
| ------------------ | ----------- | ---------------------------------------------------------------------------------------------------- |
| `DISCORD_TOKEN`    | oui         | Token du bot.                                                                                        |
| `DISCORD_GUILD_ID` | non         | Enregistre les commandes sur ce seul serveur (immédiat). Sinon, enregistrement global (jusqu'à 1 h). |

Les runs et la configuration sont stockées en JSON dans le dossier `data/` du projet (monté dans le conteneur). Le mot de passe de la room y est conservé en clair.

### 3. Lancer

```bash
bin/console.sh up      # prépare data/ et les logs, construit l'image et lance le bot
bin/console.sh logs    # affiche les logs
bin/console.sh down    # arrête le bot
```

Avant chaque lancement, le script rend `data/` et le dossier des logs (`/var/log/archipelagolngaz-discord/bot.log`) modifiables par le conteneur, même sur un NAS. Le conteneur tourne avec l'utilisateur qui lance le script ; `HOST_UID`, `HOST_GID` et `LOG_DIR`, dans l'environnement ou dans `.env`, permettent de changer l'utilisateur et le dossier des logs.

## Développement

```bash
bin/console.sh dev        # lance le bot avec rechargement à chaud
bin/console.sh typecheck  # vérifie les types
bin/console.sh help       # liste toutes les commandes
```

## Avertissement

Ce projet a été en grande partie généré par IA ([Claude Code](https://claude.com/claude-code)), puis relu et testé à la main. Le code est fourni tel quel : signalez les bugs dans les issues.

## Licence

[MIT](LICENSE)
