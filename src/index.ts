import { loadConfig } from "./config.js";
import { createBot } from "./discord/bot.js";
import { logger } from "./logger.js";
import { RunService } from "./runs/RunService.js";
import { GuildStorage } from "./storage/GuildStorage.js";

/** Dossier des données, relatif au dossier de travail ; monté depuis `./data` par Docker Compose. */
const DATA_DIR = "data";

// Erreurs fatales : sans ces gestionnaires, Node s'arrêterait sans rien écrire dans le fichier de log.
process.on("uncaughtException", (error) => {
  logger.error("Erreur fatale non interceptée, arrêt du bot.", error);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  logger.error("Promesse rejetée sans gestion d'erreur, arrêt du bot.", reason);
  process.exit(1);
});

async function main(): Promise<void> {
  const config = loadConfig();
  const runs = new RunService(new GuildStorage(DATA_DIR));
  const bot = createBot(config, { runs });

  // Arrêt propre : `docker stop` envoie SIGTERM.
  const shutdown = async (signal: string) => {
    logger.info(`${signal} reçu, arrêt en cours…`);
    await bot.destroy();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown("SIGINT"));
  process.once("SIGTERM", () => void shutdown("SIGTERM"));

  await bot.login(config.discordToken);
}

main().catch((error: unknown) => {
  logger.error("Le bot n'a pas pu démarrer.", error);
  process.exit(1);
});
