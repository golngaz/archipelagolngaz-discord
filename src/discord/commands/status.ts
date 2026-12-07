import { Colors, EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import type { Command } from "./Command.js";

export const statusCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("status")
    .setDescription("Indique si le serveur Archipelago est en ligne et quelle run il héberge.")
    .setContexts(InteractionContextType.Guild),

  async execute(interaction, { runs }) {
    await interaction.deferReply();
    const status = await runs.status(interaction.guildId);

    const embed = new EmbedBuilder().addFields({ name: "Serveur", value: `\`${status.address}\``, inline: true });

    if (status.liveSeed) {
      embed
        .setTitle("🟢 Serveur en ligne")
        .setColor(Colors.Green)
        .addFields({ name: "Seed en cours", value: `\`${status.liveSeed}\``, inline: true });
      if (status.liveRun) {
        embed.addFields({ name: "Joueurs", value: String(status.liveRun.players.length), inline: true });
      } else {
        embed.addFields({ name: "⚠️ Run non enregistrée", value: status.extractionError ?? "Erreur inconnue." });
      }
    } else {
      embed
        .setTitle("🔴 Serveur hors ligne")
        .setColor(Colors.Red)
        .addFields({
          name: "Run par défaut",
          value: status.lastOnlineSeed ? `\`${status.lastOnlineSeed}\`` : "aucune",
          inline: true,
        });
    }

    await interaction.editReply({ embeds: [embed] });
  },
};
