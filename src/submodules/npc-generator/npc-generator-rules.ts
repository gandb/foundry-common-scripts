import {
  NpcData,
  allLineIds,
  combinationKeys,
  groupLineIds,
} from "./npc-generator-types";

export type IssueSeverity = "error" | "warning";

export interface NpcIssue {
  text: string;
  severity: IssueSeverity;
}

export type AudioState = "ok" | "missing" | "unconfirmed";

/**
 * Sound files are derived from the NPC name and the line id — never invented:
 * modules/<module>/sounds/npcs/<nome>/<003>/<nome>003.<fmt>
 *
 * The module is the one the NPC belongs to, taken from its portrait path, so an
 * NPC imported from another module keeps its own sounds (the Minsc lives in
 * forgotten-realms, not in the module running the configurator).
 */
export function npcModuleId(npc: NpcData, fallback: string): string {
  const match = /^modules\/([^/]+)\//.exec(npc.retrato ?? "");
  return match ? match[1] : fallback;
}

export function soundPath(
  moduleId: string,
  npc: NpcData,
  lineId: number,
): string {
  const padded = String(lineId).padStart(3, "0");
  return `modules/${npcModuleId(npc, moduleId)}/sounds/npcs/${npc.nome}/${padded}/${npc.nome}${padded}.${npc.formatoSom}`;
}

export interface ValidationContext {
  /** Line ids whose sound file was seen on disk. */
  confirmedAudio: Set<string>;
}

/** Everything the master has to fix before exporting. */
export function validateNpc(npc: NpcData, context: ValidationContext): NpcIssue[] {
  const issues: NpcIssue[] = [];

  if (/[^A-Za-z0-9_.-]/.test(npc.nome)) {
    issues.push({
      text: `O nome «${npc.nome}» não serve para a pasta do som (sem espaços nem acentos)`,
      severity: "error",
    });
  }

  Object.keys(npc.grupos).forEach((constant) => {
    const groupId = npc.grupos[constant];
    const ids = groupLineIds(npc, constant);
    if (ids.length === 0) {
      issues.push({ text: `Grupo ${constant} (${groupId}) está vazio`, severity: "error" });
    }
    ids.forEach((id) => {
      if (!npc.lines[String(id)]) {
        issues.push({
          text: `Id ${id} do grupo ${constant} não tem texto`,
          severity: "error",
        });
      }
      if (!context.confirmedAudio.has(`${npc.nome}/${id}`)) {
        issues.push({
          text: `Id ${id} do grupo ${constant} não tem ficheiro de som confirmado`,
          severity: "warning",
        });
      }
    });
  });

  combinationKeys(npc).forEach((key) => {
    const ids = key.split(";");
    if (ids.length !== 2) {
      issues.push({
        text: `Combinação ${key} tem de juntar exactamente duas condições`,
        severity: "error",
      });
    }
    ids.forEach((id) => {
      if (!constantOf(npc, id)) {
        issues.push({
          text: `Combinação ${key} usa o grupo ${id}, que não existe`,
          severity: "error",
        });
      }
    });
    if (!npc.groupToLines[key]) {
      issues.push({
        text: `Combinação ${key} não tem fala específica`,
        severity: "warning",
      });
    }
  });

  Object.keys(npc.grupos).forEach((constant) => {
    const used = npc.categorias.some((category) =>
      category.telas.some((screen) => screen.grupos.includes(constant)),
    );
    if (!used) {
      issues.push({
        text: `Grupo ${constant} não aparece em nenhuma tela`,
        severity: "warning",
      });
    }
  });

  allLineIds(npc).forEach((id) => {
    if (!npc.lines[String(id)]) {
      issues.push({ text: `Id ${id} referido sem texto no NPC`, severity: "error" });
    }
  });

  return dedupe(issues);
}

function dedupe(issues: NpcIssue[]): NpcIssue[] {
  const seen = new Set<string>();
  return issues.filter((issue) => {
    const key = `${issue.severity}:${issue.text}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function constantOf(npc: NpcData, groupId: string): string | undefined {
  return Object.keys(npc.grupos).find((key) => npc.grupos[key] === groupId);
}

export interface GroupCreation {
  constant: string;
  number: number;
}

export type GroupCreationResult =
  | { ok: true }
  | { ok: false; message: string };

/** A constant must be unique and its number cannot belong to another group. */
export function checkGroupCreation(
  npc: NpcData,
  creation: GroupCreation,
): GroupCreationResult {
  const constant = creation.constant.trim().toUpperCase().replace(/\s+/g, "_");
  if (!/^[A-Z][A-Z0-9_]*$/.test(constant)) {
    return {
      ok: false,
      message: "A constante precisa de um nome: letras maiúsculas, números e _.",
    };
  }
  if (Object.keys(npc.grupos).includes(constant)) {
    return { ok: false, message: `Já existe a constante ${constant}.` };
  }
  if (!Number.isInteger(creation.number) || creation.number <= 0) {
    return { ok: false, message: "O número tem de ser inteiro e maior que zero." };
  }
  const owner = constantOf(npc, String(creation.number));
  if (owner) {
    return {
      ok: false,
      message: `O número ${creation.number} já pertence ao grupo ${owner}.`,
    };
  }
  return { ok: true };
}

/** The next number nobody uses, so the master starts from a free one. */
export function nextGroupNumber(npc: NpcData): number {
  const numbers = Object.values(npc.grupos).map(Number).filter(Number.isFinite);
  return numbers.length === 0 ? 1 : Math.max(...numbers) + 1;
}

/** The next line id nobody uses. */
export function nextLineId(npc: NpcData): number {
  const ids = allLineIds(npc).concat(Object.keys(npc.lines).map(Number));
  const finite = ids.filter(Number.isFinite);
  return finite.length === 0 ? 1 : Math.max(...finite) + 1;
}
