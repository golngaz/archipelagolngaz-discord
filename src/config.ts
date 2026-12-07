/**
 * Configuration lue depuis les variables d'environnement (fichier `.env` chargé par Docker Compose).
 */
export interface Config {
  /** Token du bot, depuis le portail développeur Discord. */
  readonly discordToken: string;
  /**
   * Si défini, les commandes slash sont enregistrées sur ce serveur uniquement (mise à jour instantanée,
   * pratique en développement). Sinon, elles sont enregistrées globalement (propagation plus lente).
   */
  readonly discordGuildId: string | undefined;
}

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`La variable d'environnement ${name} est obligatoire.`);
  }
  return value;
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}

export function loadConfig(): Config {
  return {
    discordToken: requireEnv("DISCORD_TOKEN"),
    discordGuildId: optionalEnv("DISCORD_GUILD_ID"),
  };
}
