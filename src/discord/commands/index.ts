import type { Command } from "./Command.js";
import { connectCommand } from "./connect.js";
import { ipCommand } from "./ip.js";
import { itemsCommand } from "./items.js";
import { locationsCommand } from "./locations.js";
import { progressCommand } from "./progress.js";
import { removeCommand } from "./remove.js";
import { runsCommand } from "./runs.js";
import { setCommand } from "./set.js";
import { statusCommand } from "./status.js";

/** Toutes les commandes du bot. Pour en ajouter une : créer son fichier puis l'ajouter ici. */
export const commands: readonly Command[] = [
  connectCommand,
  statusCommand,
  ipCommand,
  itemsCommand,
  locationsCommand,
  progressCommand,
  runsCommand,
  setCommand,
  removeCommand,
];
