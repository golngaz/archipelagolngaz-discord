import {
  Client,
  Events,
  GatewayIntentBits,
  MessageFlags,
  type AutocompleteInteraction,
  type ChatInputCommandInteraction,
  type Interaction,
} from "discord.js";
import type { Config } from "../config.js";
import { UserFacingError } from "../errors.js";
import { logger } from "../logger.js";
import type { CommandContext } from "./commands/Command.js";
import { commands } from "./commands/index.js";

const commandsByName = new Map(commands.map((command) => [command.data.name, command]));

/** Crée le client Discord, branche les commandes slash et les enregistre une fois connecté. */
export function createBot(config: Config, context: CommandContext): Client {
  // Seul l'intent « Guilds » est nécessaire : le bot n'écoute que des commandes slash.
  const client = new Client({ intents: [GatewayIntentBits.Guilds] });

  client.once(Events.ClientReady, async (readyClient) => {
    logger.info(`Connecté à Discord en tant que ${readyClient.user.tag}.`);
    await registerCommands(readyClient, config.discordGuildId);
  });

  // Sans écouteur, un événement « error » non écouté ferait planter le processus.
  client.on(Events.Error, (error) => logger.error("Erreur du client Discord.", error));
  client.on(Events.Warn, (message) => logger.warn(`Avertissement du client Discord : ${message}`));

  client.on(Events.InteractionCreate, (interaction) => void routeInteraction(interaction, context));

  return client;
}

async function registerCommands(client: Client<true>, guildId: string | undefined): Promise<void> {
  const body = commands.map((command) => command.data.toJSON());
  try {
    if (guildId) {
      await client.application.commands.set(body, guildId);
      logger.info(`${body.length} commandes enregistrées sur le serveur ${guildId}.`);
    } else {
      await client.application.commands.set(body);
      logger.info(`${body.length} commandes enregistrées globalement (propagation jusqu'à 1 h).`);
    }
  } catch (error) {
    logger.error("Échec de l'enregistrement des commandes slash.", error);
  }
}

async function routeInteraction(interaction: Interaction, context: CommandContext): Promise<void> {
  if (!interaction.inCachedGuild()) {
    return;
  }
  if (interaction.isChatInputCommand()) {
    await runCommand(interaction, context);
  } else if (interaction.isAutocomplete()) {
    await runAutocomplete(interaction, context);
  }
}

async function runCommand(interaction: ChatInputCommandInteraction<"cached">, context: CommandContext): Promise<void> {
  const command = commandsByName.get(interaction.commandName);
  if (!command) {
    logger.warn(`Commande inconnue reçue : ${interaction.commandName}`);
    return;
  }

  logger.info(`[${interaction.guildId}] /${interaction.commandName} par ${interaction.user.tag}`);
  try {
    await command.execute(interaction, context);
  } catch (error) {
    const message =
      error instanceof UserFacingError ? `❌ ${error.message}` : "❌ Une erreur inattendue est survenue.";
    if (!(error instanceof UserFacingError)) {
      logger.error(`Erreur pendant l'exécution de /${interaction.commandName}.`, error);
    }
    await replyWithError(interaction, message);
  }
}

async function runAutocomplete(
  interaction: AutocompleteInteraction<"cached">,
  context: CommandContext,
): Promise<void> {
  try {
    await commandsByName.get(interaction.commandName)?.autocomplete?.(interaction, context);
  } catch (error) {
    logger.warn(`Autocomplétion de /${interaction.commandName} impossible.`, error);
  }
}

async function replyWithError(interaction: ChatInputCommandInteraction<"cached">, content: string): Promise<void> {
  try {
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply({ content, embeds: [] });
    } else {
      await interaction.reply({ content, flags: MessageFlags.Ephemeral });
    }
  } catch (error) {
    logger.warn("Impossible de répondre à l'interaction.", error);
  }
}
