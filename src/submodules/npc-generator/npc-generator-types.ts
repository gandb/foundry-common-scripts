/**
 * Data model of the Special NPC generator (R12).
 *
 * The shape mirrors what the runtime already reads (lines, groupToLines,
 * grupos) so a generated NPC needs no hand-written TypeScript.
 */

/** Group key -> semicolon-separated line ids ("4" -> "5;43;77", "2;22" -> "26"). */
export type GroupToLines = Record<string, string>;

/** Line id -> spoken text. */
export type NpcLines = Record<string, string>;

/** Constant name -> numeric group id ("IN_FOREST" -> "4"). */
export type NpcGroups = Record<string, string>;

export interface NpcScreenData {
  nome: string;
  grupos: string[];
}

export interface NpcCategoryData {
  nome: string;
  telas: NpcScreenData[];
}

export interface NpcData {
  id: string;
  nome: string;
  ativo: boolean;
  retrato: string;
  ator: string;
  idioma: string;
  formatoSom: string;
  categorias: NpcCategoryData[];
  grupos: NpcGroups;
  groupToLines: GroupToLines;
  lines: NpcLines;
}

export interface NpcDatabase {
  version: number;
  npcs: NpcData[];
}

export const NPC_DATABASE_VERSION = 1;

export function emptyDatabase(): NpcDatabase {
  return { version: NPC_DATABASE_VERSION, npcs: [] };
}

export function emptyNpc(nome: string): NpcData {
  return {
    id: slugify(nome),
    nome,
    ativo: true,
    retrato: "",
    ator: nome,
    idioma: "pt-BR",
    formatoSom: "ogg",
    categorias: [],
    grupos: {},
    groupToLines: {},
    lines: {},
  };
}

export function slugify(text: string): string {
  const slug = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return slug || "npc";
}

/** Line ids of one group, in storage order, ignoring empties. */
export function groupLineIds(npc: NpcData, constant: string): number[] {
  const groupId = npc.grupos[constant];
  if (groupId === undefined) {
    return [];
  }
  return parseIds(npc.groupToLines[groupId] ?? "");
}

/** Line ids of a combination key ("2;22"). */
export function combinationLineIds(npc: NpcData, key: string): number[] {
  return parseIds(npc.groupToLines[key] ?? "");
}

function parseIds(raw: string): number[] {
  return raw
    .split(";")
    .filter(Boolean)
    .map(Number)
    .filter((id) => Number.isFinite(id));
}

/** Every line id the NPC references, group keys included. */
export function allLineIds(npc: NpcData): number[] {
  const ids = new Set<number>();
  Object.values(npc.groupToLines).forEach((raw) =>
    parseIds(raw).forEach((id) => ids.add(id)),
  );
  return [...ids];
}

export function totalLines(npc: NpcData): number {
  return Object.values(npc.groupToLines)
    .flatMap((raw) => raw.split(";"))
    .filter(Boolean).length;
}

export function isCombinationKey(key: string): boolean {
  return key.includes(";");
}

export function combinationKeys(npc: NpcData): string[] {
  return Object.keys(npc.groupToLines).filter(isCombinationKey);
}
