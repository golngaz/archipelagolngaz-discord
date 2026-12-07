import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import { progressOf, type PlayerProgress } from "../../runs/queries.js";
import { joinWithinLimit, md, progressBar, runFooter } from "../format.js";
import type { Command } from "./Command.js";
import { autocompleteRunOptions, OPTION, runOption } from "./sharedOptions.js";

export const progressCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("progress")
    .setDescription("Affiche la progression de chaque joueur (locations cochées, objectif atteint).")
    .setContexts(InteractionContextType.Guild)
    .addStringOption(runOption),

  async execute(interaction, { runs }) {
    await interaction.deferReply();

    const resolved = await runs.resolveRun(interaction.guildId, {
      seed: interaction.options.getString(OPTION.run) ?? undefined,
      refresh: "all",
    });

    const progress = resolved.run.players.map(progressOf).sort((a, b) => b.ratio - a.ratio);
    const totalChecked = progress.reduce((sum, entry) => sum + entry.checked, 0);
    const total = progress.reduce((sum, entry) => sum + entry.total, 0);

    const embed = new EmbedBuilder()
      .setTitle("📊 Progression de la run")
      .setDescription(joinWithinLimit(progress.map(formatProgress)))
      .setFooter({ text: `Total : ${totalChecked}/${total} locations · ${runFooter(resolved)}` });

    await interaction.editReply({ embeds: [embed] });
  },

  autocomplete: autocompleteRunOptions,
};

function formatProgress({ player, checked, total, ratio }: PlayerProgress): string {
  const goal = player.goalReached ? " 🏁" : "";
  const percent = Math.floor(ratio * 100);
  return `**${md(player.name)}**${goal} — ${md(player.game)}\n${progressBar(ratio)} ${checked}/${total} (${percent} %)`;
}
