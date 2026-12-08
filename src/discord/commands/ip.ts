import { InteractionContextType, SlashCommandBuilder } from "discord.js";
import type { Command } from "./Command.js";

export const ipCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("ip")
    .setDescription("Affiche l'adresse (hôte:port) du serveur Archipelago configuré.")
    .setContexts(InteractionContextType.Guild),

  async execute(interaction, { runs }) {
    const address = await runs.getServerAddress(interaction.guildId);
    // Bloc de code : copiable d'un geste, y compris sur mobile.
    await interaction.reply(`🌐 Serveur Archipelago :\n\`\`\`\n${address}\n\`\`\``);
  },
};
