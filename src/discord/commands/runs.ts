import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import type { Run } from "../../runs/model.js";
import { joinWithinLimit, relativeTime } from "../format.js";
import type { Command } from "./Command.js";

export const runsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("runs")
    .setDescription("Liste les runs enregistrées et leur seed.")
    .setContexts(InteractionContextType.Guild),

  async execute(interaction, { runs }) {
    // Différée : la lecture de toutes les runs sauvegardées peut prendre un moment.
    await interaction.deferReply();
    const { runs: allRuns, lastOnlineSeed } = await runs.listRuns(interaction.guildId);

    const embed = new EmbedBuilder()
      .setTitle("🗂️ Runs enregistrées")
      .setDescription(
        allRuns.length
          ? joinWithinLimit(allRuns.map((run) => formatRun(run, run.seedName === lastOnlineSeed)))
          : "Aucune run enregistrée. Utilise `/connect` pour commencer.",
      )
      .setFooter({ text: "⭐ = run par défaut · /set <run> pour basculer sur une autre run et son serveur" });

    await interaction.editReply({ embeds: [embed] });
  },
};

function formatRun(run: Run, isDefault: boolean): string {
  const marker = isDefault ? "⭐ " : "";
  return (
    `${marker}\`${run.seedName}\` — ${run.players.length} joueur(s) sur \`${run.address}\`\n` +
    `  ↳ vue en ligne ${relativeTime(run.lastSeenOnlineAt)}, enregistrée ${relativeTime(run.firstSeenAt)}`
  );
}
