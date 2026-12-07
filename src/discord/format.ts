import { escapeMarkdown, time, TimestampStyles } from "discord.js";
import type { ItemClassification } from "../runs/model.js";
import type { ResolvedRun } from "../runs/RunService.js";

/** Limite de caractères de la description d'un embed Discord. */
const EMBED_DESCRIPTION_LIMIT = 4096;

const CLASSIFICATION_LABELS: Record<ItemClassification, string> = {
  progression: "progression",
  useful: "utile",
  trap: "piège",
  filler: "filler",
};

export function classificationLabel(classification: ItemClassification): string {
  return CLASSIFICATION_LABELS[classification];
}

/** Échappe le Markdown : les noms Archipelago contiennent souvent `_` ou `*`. */
export function md(text: string): string {
  return escapeMarkdown(text);
}

export function relativeTime(isoDate: string): string {
  return time(new Date(isoDate), TimestampStyles.RelativeTime);
}

/** Barre de progression textuelle, ex. `▰▰▰▱▱▱▱▱▱▱`. */
export function progressBar(ratio: number, width = 10): string {
  const filled = Math.round(ratio * width);
  return "▰".repeat(filled) + "▱".repeat(width - filled);
}

/** Pied d'embed indiquant d'où viennent les données. */
export function runFooter({ run, live }: ResolvedRun): string {
  return live ? `Run ${run.seedName} · en ligne` : `Run ${run.seedName} · données sauvegardées (pas la run en ligne)`;
}

/**
 * Assemble des blocs de texte sans dépasser la limite d'un embed ;
 * les blocs en trop sont remplacés par un message invitant à affiner la recherche.
 */
export function joinWithinLimit(blocks: readonly string[], limit = EMBED_DESCRIPTION_LIMIT): string {
  const kept: string[] = [];
  let length = 0;

  for (const [index, block] of blocks.entries()) {
    const remaining = blocks.length - index;
    const overflowNotice = `\n… et ${remaining} autre(s) résultat(s) : précise ta recherche.`;
    if (length + block.length + 1 + overflowNotice.length > limit) {
      return kept.join("\n") + overflowNotice;
    }
    kept.push(block);
    length += block.length + 1;
  }
  return kept.join("\n");
}
