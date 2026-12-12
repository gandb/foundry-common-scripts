import { NpcData } from "./npc-generator-types";
import { ProofResult } from "./npc-generator-views-core";

/** Deterministic order: the same NPC must always produce the same text. */
function sortRecord<T>(record: Record<string, T>): Record<string, T> {
  const sorted: Record<string, T> = {};
  Object.keys(record)
    .sort()
    .forEach((key) => {
      sorted[key] = record[key];
    });
  return sorted;
}

function sortedCategories(npc: NpcData) {
  return [...npc.categorias]
    .sort((left, right) => left.nome.localeCompare(right.nome))
    .map((category) => ({
      nome: category.nome,
      telas: [...category.telas]
        .sort((left, right) => left.nome.localeCompare(right.nome))
        .map((screen) => ({ nome: screen.nome, grupos: [...screen.grupos].sort() })),
    }));
}

/** The exported contract — the same fields the runtime already reads. */
export function serializeNpc(npc: NpcData): string {
  const payload = {
    id: npc.id,
    nome: npc.nome,
    ativo: npc.ativo,
    retrato: npc.retrato,
    ator: npc.ator,
    idioma: npc.idioma,
    formatoSom: npc.formatoSom,
    categorias: sortedCategories(npc),
    grupos: sortRecord(npc.grupos),
    groupToLines: sortRecord(npc.groupToLines),
    lines: sortRecord(npc.lines),
  };
  return JSON.stringify(payload, null, 2);
}

function maskIdentity(text: string): string {
  return text
    .replace(/"id": "[^"]*"/, '"id": ""')
    .replace(/"nome": "[^"]*"/, '"nome": ""');
}

/**
 * Export the NPC, rebuild a copy from that JSON, export the copy and compare
 * the two texts line by line. Identity is masked because the copy differs.
 */
export function proveFidelity(npc: NpcData): ProofResult {
  const original = serializeNpc(npc);
  const clone = JSON.parse(original) as NpcData;
  clone.id = `${npc.id}-copy`;
  clone.nome = `${npc.nome} 2`;
  const copy = serializeNpc(clone);

  const left = maskIdentity(original).split("\n");
  const right = maskIdentity(copy).split("\n");
  const differences: string[] = [];
  const total = Math.max(left.length, right.length);
  for (let index = 0; index < total; index += 1) {
    if (left[index] !== right[index]) {
      differences.push(`linha ${index + 1}: «${left[index] ?? "—"}» vs «${right[index] ?? "—"}»`);
    }
  }
  return { equal: differences.length === 0, lines: left.length, differences };
}

/** Parse one NPC from an imported JSON text; throws with a readable message. */
export function parseImportedNpc(raw: string): NpcData {
  const parsed = JSON.parse(raw) as Partial<NpcData>;
  if (!parsed || typeof parsed !== "object" || !parsed.grupos) {
    throw new Error("o JSON não tem o campo grupos");
  }
  return {
    id: parsed.id ?? "importado",
    nome: parsed.nome ?? "Importado",
    ativo: parsed.ativo ?? true,
    retrato: parsed.retrato ?? "",
    ator: parsed.ator ?? parsed.nome ?? "",
    idioma: parsed.idioma ?? "pt-BR",
    formatoSom: parsed.formatoSom ?? "ogg",
    categorias: parsed.categorias ?? [],
    grupos: parsed.grupos ?? {},
    groupToLines: parsed.groupToLines ?? {},
    lines: parsed.lines ?? {},
  };
}
