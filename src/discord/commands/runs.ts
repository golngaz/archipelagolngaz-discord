import { EmbedBuilder, InteractionContextType, SlashCommandBuilder } from "discord.js";
import type { Run } from "../../runs/model.js";
import { md, relativeTime } from "../format.js";
import type { Command } from "./Command.js";

/** Discord limite un embed à 25 champs… */
const MAX_FIELDS = 25;
/** … et à 6000 caractères au total : on garde de la marge pour le titre et le pied. */
const MAX_FIELDS_LENGTH = 5500;
/** Longueur maximale de la liste des joueurs d'une run, pour garder chaque fiche lisible. */
const MAX_PLAYERS_LENGTH = 150;

export const runsCommand: Command = {
  data: new SlashCommandBuilder()
    .setName("runs")
    .setDescription("Liste les runs enregistrées et leur seed.")
    .setContexts(InteractionContextType.Guild),

  async execute(interaction, { runs }) {
    // Différée : la lecture de toutes les runs sauvegardées peut prendre un moment.
    await interaction.deferReply();
    const { runs: allRuns, lastOnlineSeed } = await runs.listRuns(interaction.guildId);

    const embed = new EmbedBuilder().setTitle(`🗂️ Runs enregistrées (${allRuns.length})`);
    if (!allRuns.length) {
      embed.setDescription("Aucune run enregistrée. Utilise `/connect` pour commencer.");
    }

    // Une fiche par run, de la plus récemment vue en ligne à la plus ancienne, dans les limites d'un embed.
    let length = 0;
    for (const run of allRuns.slice(0, MAX_FIELDS)) {
      const field = runField(run, run.seedName === lastOnlineSeed);
      length += field.name.length + field.value.length;
      if (length > MAX_FIELDS_LENGTH) {
        break;
      }
      embed.addFields(field);
    }

    const hidden = allRuns.length - (embed.data.fields?.length ?? 0);
    embed.setFooter({
      text:
        (hidden > 0 ? `${hidden} run(s) plus ancienne(s) non affichée(s) · ` : "") +
        "⭐ = run par défaut · /set <run> pour basculer · /remove <run> pour supprimer",
    });

    await interaction.editReply({ embeds: [embed] });
  },
};

function runField(run: Run, isDefault: boolean): { name: string; value: string } {
  return {
    name: `${isDefault ? "⭐ " : ""}${run.seedName}`,
    value: [
      `🌐 \`${run.address}\` · 👥 ${run.players.length} joueur(s)`,
      `🎮 ${playerList(run)}`,
      `🕒 Vue en ligne ${relativeTime(run.lastSeenOnlineAt)} · 📥 enregistrée ${relativeTime(run.firstSeenAt)}`,
    ].join("\n"),
  };
}

/** Noms des joueurs, tronqués pour garder chaque fiche lisible. */
function playerList(run: Run): string {
  const names: string[] = [];
  let length = 0;
  for (const [index, player] of run.players.entries()) {
    const name = md(player.name);
    if (length + name.length > MAX_PLAYERS_LENGTH) {
      names.push(`… (+${run.players.length - index})`);
      break;
    }
    names.push(name);
    length += name.length + 2;
  }
  return names.join(", ") || "aucun joueur";
}
