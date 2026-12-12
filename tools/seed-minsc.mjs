/**
 * Builds the seed JSON of the real Minsc NPC from the runtime sources.
 *
 * The runtime owns the data: `minsc-lines.ts` (lines, groupToLines, groups) and
 * `minsc.ts` (the screens the master clicks). This script reads both and writes
 * one NPC in the configurator's contract, so the generator never holds a copy
 * somebody typed by hand.
 *
 *   node tools/seed-minsc.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const source = resolve(
  here,
  "../../../forgotten-realms/scripts/src",
);
const output = resolve(here, "../../npcs/minsc.json");

function balancedCall(text, startIndex) {
  let depth = 0;
  for (let i = startIndex; i < text.length; i += 1) {
    if (text[i] === "(") depth += 1;
    else if (text[i] === ")") {
      depth -= 1;
      if (depth === 0) return text.slice(startIndex + 1, i);
    }
  }
  return "";
}

function splitArguments(raw) {
  const args = [];
  let depth = 0;
  let current = "";
  for (const char of raw) {
    if (char === "(" || char === "[" || char === "{") depth += 1;
    if (char === ")" || char === "]" || char === "}") depth -= 1;
    if (char === "," && depth === 0) {
      args.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) args.push(current.trim());
  return args;
}

function buttonsOf(body) {
  const buttons = [];
  const marker = "createButton(";
  let index = body.indexOf(marker);
  while (index >= 0) {
    const raw = balancedCall(body, index + marker.length - 1);
    const args = splitArguments(raw);
    const label = (args[1] ?? "").replace(/^"|"$/g, "");
    const kind = (args[3] ?? "").replace(/^"|"$/g, "");
    const action = (args[4] ?? "") + (args[5] ?? "");
    const group = /minscGroups\.([A-Z0-9_]+)/.exec(action);
    const submenu = /this\.(\w+)\(\)/.exec(action);
    buttons.push({
      label,
      kind,
      group: group ? group[1] : null,
      submenu: submenu ? submenu[1] : null,
    });
    index = body.indexOf(marker, index + marker.length);
  }
  return buttons;
}

/** The heading the runtime screen renders, when the code states one. */
function menuTitle(body) {
  const heading = /<H1>([^<]+)<\/H1>/i.exec(body);
  return heading ? heading[1].replace(/:\s*$/, "").trim() : null;
}

function methodsOf(text) {  const methods = new Map();
  const pattern = /public async (\w+)\(/g;
  const marks = [];
  let match = pattern.exec(text);
  while (match) {
    marks.push({ name: match[1], index: match.index });
    match = pattern.exec(text);
  }
  marks.forEach((mark, position) => {
    const end = position + 1 < marks.length ? marks[position + 1].index : text.length;
    methods.set(mark.name, text.slice(mark.index, end));
  });
  return methods;
}

function runtimeData(text) {
  const linesStart = text.indexOf("export const minscLines");
  const mapStart = text.indexOf("export const minscGroupToLines");
  const groupsStart = text.indexOf("export const minscGroups");
  const prep = (chunk) =>
    chunk
      .replace(/export const (\w+)\s*:\s*[^=]+=/, "const $1 =")
      .replace(/export const (\w+) =/, "const $1 =")
      .replace(/const (\w+) = new Map/, "const $1 = new Map")
      .replace(/\}\s+as const;\s*$/, "};");
  const code = [
    prep(text.slice(linesStart, mapStart)),
    prep(text.slice(mapStart, groupsStart)),
    prep(text.slice(groupsStart)),
    "return { minscLines, minscGroupToLines, minscGroups };",
  ].join("\n");
  return new Function(code)();
}

function buildTree(methods) {
  const start = methods.get("startScreen") ?? "";
  const categories = buttonsOf(start)
    .filter((button) => button.submenu)
    .map((button) => {
      const categoryMethod = methods.get(button.submenu) ?? "";
      const categoryButtons = buttonsOf(categoryMethod);
      // Two buttons can reach the same screen; a tela is identified by its name.
      const telas = new Map();
      const addTela = (nome, grupos) => {
        const current = telas.get(nome) ?? [];
        const merged = [...current];
        grupos.forEach((group) => {
          if (!merged.includes(group)) merged.push(group);
        });
        telas.set(nome, merged);
      };
      const own = categoryButtons.filter((entry) => entry.group).map((entry) => entry.group);
      if (own.length) {
        addTela(menuTitle(categoryMethod) ?? button.label, own);
      }
      categoryButtons
        .filter((entry) => entry.submenu)
        .forEach((entry) => {
          const subMethod = methods.get(entry.submenu) ?? "";
          const subButtons = buttonsOf(subMethod);
          const groups = subButtons.filter((item) => item.group).map((item) => item.group);
          if (groups.length) {
            addTela(entry.label, groups);
          }
          subButtons
            .filter((item) => item.submenu)
            .forEach((deep) => {
              const deepButtons = buttonsOf(methods.get(deep.submenu) ?? "");
              const deepGroups = deepButtons
                .filter((item) => item.group)
                .map((item) => item.group);
              if (deepGroups.length) {
                addTela(deep.label, deepGroups);
              }
            });
        });
      return {
        nome: button.label,
        telas: [...telas.entries()].map(([nome, grupos]) => ({ nome, grupos })),
      };
    });
  return categories;
}

const linesText = readFileSync(resolve(source, "minsc-lines.ts"), "utf8");
const screenText = readFileSync(resolve(source, "minsc.ts"), "utf8");
const { minscLines, minscGroupToLines, minscGroups } = runtimeData(linesText);

const groupToLines = {};
for (const [key, value] of minscGroupToLines.entries()) {
  groupToLines[key] = value;
}

const npc = {
  id: "minsc",
  nome: "Minsc",
  ativo: true,
  retrato: "modules/forgotten-realms/images/npcs/minsc.webp",
  ator: "Minsc de Rasemen",
  idioma: "pt-BR",
  formatoSom: "ogg",
  categorias: buildTree(methodsOf(screenText)),
  grupos: { ...minscGroups },
  groupToLines,
  lines: Object.fromEntries(
    Object.entries(minscLines).map(([id, text]) => [String(id), String(text)]),
  ),
};

mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, `${JSON.stringify(npc, null, 2)}\n`, "utf8");

const screens = npc.categorias.reduce((total, category) => total + category.telas.length, 0);
const covered = new Set(
  npc.categorias.flatMap((category) => category.telas.flatMap((tela) => tela.grupos)),
);
const missing = Object.keys(npc.grupos).filter((constant) => !covered.has(constant));

console.log(
  JSON.stringify(
    {
      output,
      categorias: npc.categorias.length,
      telas: screens,
      grupos: Object.keys(npc.grupos).length,
      linhas: Object.keys(npc.lines).length,
      chavesDeGrupo: Object.keys(npc.groupToLines).length,
      gruposSemTela: missing,
    },
    null,
    2,
  ),
);
