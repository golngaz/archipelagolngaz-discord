import { EmbedBuilder, InteractionContextType, MessageFlags, SlashCommandBuilder } from "discord.js";
import type { Location, Run } from "../../runs/model.js";
import { findPlayer, progressOf } from "../../runs/queries.js";
import { fuzzySearch } from "../../search/fuzzySearch.js";
import { classificationLabel, joinWithinLimit, md, runFooter } from "../format.js";
import type { Command } from "./Command.js";
import { autocompleteRunOptions, OPTION, playerOption, runOption, searchOption } from "./sharedOptions.js";

export const locationsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("locations")
    .setDescription("Cherche les locations du monde d'un joueur : cochées ou non, et leur contenu.")
    .setContexts(InteractionContextType.Guild)
    .addStringOption(playerOption)
    .addStringOption(searchOption)
    .addStringOption(runOption),

  async execute(interaction, { runs }) {
    // Éphémère : la réponse révèle le contenu des locations (spoiler).
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const playerName = interaction.options.getString(OPTION.player, true);
    const search = interaction.options.getString(OPTION.search) ?? "";
    const resolved = await runs.resolveRun(interaction.guildId, {
      seed: interaction.options.getString(OPTION.run) ?? undefined,
      refresh: { player: playerName },
    });

    const player = findPlayer(resolved.run, playerName);
    const matches = fuzzySearch(player.locations, search, (location) => location.name);
    const { checked, total } = progressOf(player);

    const embed = new EmbedBuilder()
      .setTitle(`📍 Locations de ${player.name}${search ? ` · « ${search} »` : ""}`)
      .setDescription(
        matches.length
          ? joinWithinLimit(matches.map((location) => formatLocation(resolved.run, location)))
          : "Aucune location ne correspond.",
      )
      .setFooter({ text: `${matches.length} résultat(s) · ${checked}/${total} cochées · ${runFooter(resolved)}` });

    await interaction.editReply({ embeds: [embed] });
  },

  autocomplete: autocompleteRunOptions,
};

function formatLocation(run: Run, location: Location): string {
  const { item } = location;
  const receiver =
    run.players.find((player) => player.slot === item.receiverSlot) ??
    run.groups.find((group) => group.slot === item.receiverSlot);

  const header = `${location.checked ? "✅" : "❌"} **${md(location.name)}** \`#${location.id}\``;
  const content = `${md(item.name)} \`#${item.id}\` (${classificationLabel(item.classification)}) pour ${md(receiver?.name ?? "?")}`;
  return `${header}\n  ↳ ${content}`;
}
