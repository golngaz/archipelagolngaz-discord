import { appendFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { inspect } from "node:util";

/**
 * Logger minimaliste : horodatage + niveau, sur la sortie standard (récupérée par `docker logs`)
 * et, en plus, dans un fichier (monté depuis `/var/log` de l'hôte par Docker Compose).
 *
 * Fichier : variable `LOG_FILE`, par défaut {@link DEFAULT_LOG_FILE} ; `LOG_FILE=off` le désactive.
 * L'écriture est synchrone pour qu'une erreur fatale soit bien dans le fichier avant l'arrêt du processus.
 */
type Level = "INFO" | "WARN" | "ERROR";

const DEFAULT_LOG_FILE = "/var/log/archipelagolngaz-discord/bot.log";

let logFile: string | undefined = resolveLogFile();

function resolveLogFile(): string | undefined {
  const value = process.env["LOG_FILE"]?.trim() || DEFAULT_LOG_FILE;
  return value === "off" ? undefined : value;
}

function write(level: Level, message: string, error?: unknown): void {
  const line = `${new Date().toISOString()} [${level}] ${message}`;
  const output = level === "INFO" ? console.log : console.error;
  output(line);
  if (error !== undefined) {
    output(error);
  }
  writeToFile(error === undefined ? line : `${line}\n${formatError(error)}`);
}

/** Pile d'appels et `cause` comprises, sur plusieurs niveaux. */
function formatError(error: unknown): string {
  return inspect(error, { depth: 5, breakLength: Infinity });
}

function writeToFile(text: string): void {
  if (!logFile) {
    return;
  }
  try {
    mkdirSync(path.dirname(logFile), { recursive: true });
    appendFileSync(logFile, `${text}\n`, "utf8");
  } catch (error) {
    // Un fichier de log inaccessible ne doit jamais arrêter le bot : on le signale une fois et on continue sans.
    console.error(`${new Date().toISOString()} [WARN] Écriture impossible dans ${logFile}, logs sur la sortie standard uniquement.`, error);
    logFile = undefined;
  }
}

export const logger = {
  info: (message: string) => write("INFO", message),
  warn: (message: string, error?: unknown) => write("WARN", message, error),
  error: (message: string, error?: unknown) => write("ERROR", message, error),
};
