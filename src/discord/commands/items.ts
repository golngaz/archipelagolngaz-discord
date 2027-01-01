import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import { findPlayer, itemsOf, unfinishedFirst, type ItemSummary } from "../../runs/queries.js";
import { fuzzySearch } from "../../search/fuzzySearch.js";
import { joinWithinLimit, md, runFooter } from "../format.js";
import type { Command } from "./Command.js";
import {
  autocompleteRunOptions,
  deferReplyWithVisibility,
  OPTION,
  playerOption,
  publicOption,
  runOption,
  searchOption,
} from "./sharedOptions.js";

export const itemsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("items")
    .setDescription("Cherche le nom exact des items d'un joueur, et s'ils ont été trouvés (sans dire où).")
    .setContexts(InteractionContextType.Guild)
    .addStringOption(playerOption)
    .addStringOption(searchOption)
    .addStringOption(runOption)
    .addBooleanOption(publicOption),

  async execute(interaction, { runs }) {
    await deferReplyWithVisibility(interaction);

    const playerName = interaction.options.getString(OPTION.player, true);
    const search = interaction.options.getString(OPTION.search) ?? "";
    const resolved = await runs.resolveRun(interaction.guildId, {
      seed: interaction.options.getString(OPTION.run) ?? undefined,
      refresh: { player: playerName },
    });

    const player = findPlayer(resolved.run, playerName);
    // Sans recherche : ce qui reste à trouver d'abord ; avec une recherche, la pertinence prime.
    const items = unfinishedFirst(itemsOf(resolved.run, player), isComplete);
    const matches = fuzzySearch(items, search, (item) => item.name);

    const embed = new EmbedBuilder()
      .setTitle(`🎁 Items de ${player.name}${search ? ` · « ${search} »` : ""}`)
      .setDescription(matches.length ? joinWithinLimit(matches.map(formatItem)) : "Aucun item ne correspond.")
      .setFooter({ text: `${summarize(matches)} · ${runFooter(resolved)}` });

    await interaction.editReply({ embeds: [embed] });
  },

  autocomplete: autocompleteRunOptions,
};

function isComplete({ count, found }: ItemSummary): boolean {
  return found === count;
}

/** ❌ aucun exemplaire trouvé, 🟡 une partie, ✅ tous ; le compte n'est affiché que s'il y a plusieurs exemplaires. */
function statusOf({ count, found }: ItemSummary): "❌" | "🟡" | "✅" {
  if (found === 0) return "❌";
  return found === count ? "✅" : "🟡";
}

function formatItem(item: ItemSummary): string {
  const copies = item.count > 1 ? ` ${item.found}/${item.count}` : "";
  return `${statusOf(item)} **${md(item.name)}**${copies}`;
}

/** Totaux du pied d'embed : items par état, puis exemplaires trouvés. */
function summarize(items: readonly ItemSummary[]): string {
  const complete = items.filter((item) => statusOf(item) === "✅").length;
  const partial = items.filter((item) => statusOf(item) === "🟡").length;
  const missing = items.length - complete - partial;
  const foundCopies = items.reduce((sum, item) => sum + item.found, 0);
  const totalCopies = items.reduce((sum, item) => sum + item.count, 0);
  return (
    `${items.length} item(s) : ${complete} trouvé(s), ${partial} partiel(s), ${missing} manquant(s)` +
    ` · ${foundCopies}/${totalCopies} exemplaires`
  );
}
