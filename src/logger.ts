/**
 * Logger minimaliste : horodatage + niveau, sur la sortie standard (récupérée par `docker logs`).
 */
type Level = "INFO" | "WARN" | "ERROR";

function write(level: Level, message: string, error?: unknown): void {
  const line = `${new Date().toISOString()} [${level}] ${message}`;
  const output = level === "INFO" ? console.log : console.error;
  output(line);
  if (error !== undefined) {
    output(error);
  }
}

export const logger = {
  info: (message: string) => write("INFO", message),
  warn: (message: string, error?: unknown) => write("WARN", message, error),
  error: (message: string, error?: unknown) => write("ERROR", message, error),
};
