import { EmbedBuilder, InteractionContextType, MessageFlags, SlashCommandBuilder } from "discord.js";
import { itemsOf, findPlayer, type ItemEntry } from "../../runs/queries.js";
import { fuzzySearch } from "../../search/fuzzySearch.js";
import { classificationLabel, joinWithinLimit, md, runFooter } from "../format.js";
import type { Command } from "./Command.js";
import { autocompleteRunOptions, OPTION, playerOption, runOption, searchOption } from "./sharedOptions.js";

export const itemsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("items")
    .setDescription("Cherche les items d'un joueur : où ils se trouvent et s'ils ont été trouvés.")
    .setContexts(InteractionContextType.Guild)
    .addStringOption(playerOption)
    .addStringOption(searchOption)
    .addStringOption(runOption),

  async execute(interaction, { runs }) {
    // Éphémère : la réponse révèle l'emplacement des items (spoiler).
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const playerName = interaction.options.getString(OPTION.player, true);
    const search = interaction.options.getString(OPTION.search) ?? "";
    const resolved = await runs.resolveRun(interaction.guildId, {
      seed: interaction.options.getString(OPTION.run) ?? undefined,
      refresh: { player: playerName },
    });

    const player = findPlayer(resolved.run, playerName);
    const matches = fuzzySearch(itemsOf(resolved.run, player), search, (entry) => entry.item.name);
    const found = matches.filter((entry) => entry.found).length;

    const embed = new EmbedBuilder()
      .setTitle(`🎁 Items de ${player.name}${search ? ` · « ${search} »` : ""}`)
      .setDescription(matches.length ? joinWithinLimit(matches.map(formatEntry)) : "Aucun item ne correspond.")
      .setFooter({ text: `${matches.length} résultat(s), ${found} trouvé(s) · ${runFooter(resolved)}` });

    await interaction.editReply({ embeds: [embed] });
  },

  autocomplete: autocompleteRunOptions,
};

function formatEntry({ item, location, finder, found }: ItemEntry): string {
  const header = `${found ? "✅" : "❌"} **${md(item.name)}** \`#${item.id}\` · ${classificationLabel(item.classification)}`;
  const where =
    location && finder
      ? `${md(location.name)} \`#${location.id}\` — monde de ${md(finder.name)} (${md(finder.game)})`
      : "inventaire de départ";
  return `${header}\n  ↳ ${where}`;
}
