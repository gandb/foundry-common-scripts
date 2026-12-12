import {
  NpcData,
  NpcDatabase,
  groupLineIds,
  totalLines,
} from "./npc-generator-types";
import { soundPath } from "./npc-generator-rules";

export const SCREEN_IDS = [
  "config",
  "manager",
  "sheet",
  "categories",
  "lines",
  "groups",
  "review",
  "export",
] as const;

export type ScreenId = (typeof SCREEN_IDS)[number];

export const SCREEN_LABELS: Record<ScreenId, [string, string]> = {
  config: ["Configurações", "A porta de entrada: módulo e configurador"],
  manager: ["NPCs no módulo", "Escolher o NPC e abrir o gerador"],
  sheet: ["Ficha", "Identidade e retrato"],
  categories: ["Mapa de categorias", "Categoria, Tela e Grupo"],
  lines: ["Falas do grupo", "Texto e áudio de cada fala"],
  groups: ["Grupos e combinações", "Constantes e contexto combinado"],
  review: ["Revisão", "O que está em falta"],
  export: ["Exportar e importar", "JSON e prova de fidelidade"],
};

export interface ProofResult {
  equal: boolean;
  lines: number;
  differences: string[];
}

/** Everything one render needs; the app owns it, the views only read it. */
export interface GeneratorView {
  database: NpcDatabase;
  npcIndex: number;
  openGroup: string;
  exported: string;
  proof: ProofResult | null;
  confirmedAudio: Set<string>;
  moduleId: string;
}

export function currentNpc(view: GeneratorView): NpcData | undefined {
  return view.database.npcs[view.npcIndex];
}

export function escapeHtml(value: unknown): string {
  return String(value).replace(/[&<>"]/g, (char) =>
    char === "&" ? "&amp;" : char === "<" ? "&lt;" : char === ">" ? "&gt;" : "&quot;",
  );
}

export function chip(label: string, tone: "ok" | "warn" | "bad" | "" = ""): string {
  const modifier = tone ? ` npc-chip--${tone}` : "";
  return `<span class="npc-chip${modifier}">${escapeHtml(label)}</span>`;
}

export function panel(body: string): string {
  return `<section class="npc-panel">${body}</section>`;
}

export function header(
  title: string,
  subtitle: string,
  actions: string = "",
): string {
  return `<div class="npc-header">
    <div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div>
    <div class="npc-actions">${actions}</div>
  </div>`;
}

export function renderRail(active: ScreenId): string {
  return `<nav class="npc-rail" aria-label="Ecrãs do configurador">${SCREEN_IDS.map(
    (id, index) => {
      const [label, hint] = SCREEN_LABELS[id];
      return `<button type="button" data-screen="${id}" aria-current="${id === active}">
        <span class="npc-rail__number">${index + 1}</span>
        <span class="npc-rail__text"><b>${escapeHtml(label)}</b><i>${escapeHtml(hint)}</i></span>
      </button>`;
    },
  ).join("")}</nav>`;
}

function npcRowSummary(npc: NpcData): string {
  const groups = Object.keys(npc.grupos).length;
  return `${escapeHtml(npc.ator)} · ${totalLines(npc)} falas · ${groups} grupos · <b>${escapeHtml(npc.id)}</b>`;
}

/** 1 — the module configuration, the level above the generator. */
function renderConfig(view: GeneratorView): string {
  const rows = view.database.npcs
    .map(
      (npc, index) => `<div class="npc-row">
        <div><div class="npc-row__id">${escapeHtml(npc.nome)}</div>
        <div class="npc-row__sub">${escapeHtml(npc.ator)} · ${totalLines(npc)} falas · <b>${escapeHtml(npc.id)}</b></div></div>
        <div class="npc-actions">
          ${chip(npc.ativo ? "ativo" : "inativo", npc.ativo ? "ok" : "")}
          <button type="button" class="npc-btn npc-btn--quiet" data-act="toggle-active" data-index="${index}">${npc.ativo ? "Desativar" : "Ativar"}</button>
        </div>
      </div>`,
    )
    .join("");
  return (
    panel(
      header(
        "Configurações do Foundry › Módulos",
        "O nível anterior ao configurador. Ativar e desativar um NPC vive aqui, não no gerador.",
      ) +
        `<div class="npc-list"><div class="npc-row"><div><div class="npc-row__id">NPC Especial</div>
        <div class="npc-row__sub">Módulo Common Scripts DnD5ed — configurador de NPCs.</div></div>
        ${chip("instalado")}</div></div>`,
    ) +
    panel(
      header(
        "NPCs no módulo",
        "Quem está ligado nesta mesa. Abrir gestor leva ao gerador.",
        `<button type="button" class="npc-btn npc-btn--primary" data-act="open-manager">Abrir gestor</button>`,
      ) +
        `<div class="npc-list">${rows || `<div class="npc-row"><div class="npc-row__sub">Ainda não há NPCs. Abre o gestor para criar o primeiro.</div></div>`}</div>`,
    ) +
    panel(
      header("O caminho", "Configurações → módulo → NPCs no módulo → gestor → configurador."),
    )
  );
}

/** 2 — the manager: pick an NPC, open it. */
function renderManager(view: GeneratorView): string {
  const rows = view.database.npcs
    .map(
      (npc, index) => `<div class="npc-row">
        <div><div class="npc-row__id">${escapeHtml(npc.nome)}</div>
        <div class="npc-row__sub">${npcRowSummary(npc)}</div></div>
        <div class="npc-actions">
          <button type="button" class="npc-btn npc-btn--quiet" data-act="remove-npc" data-index="${index}">Remover</button>
          <button type="button" class="npc-btn" data-act="open-generator" data-index="${index}">Abrir gerador</button>
        </div>
      </div>`,
    )
    .join("");
  return panel(
    header(
      "NPCs no módulo",
      "Escolhe o NPC e abre o gerador — ativar e desativar fica no nível de cima.",
      `<button type="button" class="npc-btn npc-btn--quiet" data-act="go-config">Voltar às configurações</button>
       <button type="button" class="npc-btn" data-act="import-npc">Importar JSON</button>
       <button type="button" class="npc-btn npc-btn--primary" data-act="new-npc">Novo NPC</button>`,
    ) +
      `<div class="npc-list">${rows || `<div class="npc-row"><div class="npc-row__sub">Sem NPCs. Cria o primeiro com «Novo NPC».</div></div>`}</div>`,
  );
}

/** 3 — identity. */
function renderSheet(view: GeneratorView): string {
  const npc = currentNpc(view);
  if (!npc) {
    return panel(header("Ficha", "Escolhe um NPC no gestor."));
  }
  return panel(
    header(
      `Ficha de ${npc.nome}`,
      "O que o Foundry precisa de saber para o encontrar e falar.",
      `<button type="button" class="npc-btn npc-btn--primary" data-act="save-sheet">Guardar ficha</button>`,
    ) +
      `<div class="npc-grid">
        <label class="npc-field"><span>Nome</span><input name="sheet-nome" value="${escapeHtml(npc.nome)}"></label>
        <label class="npc-field"><span>Ator no Foundry</span><input name="sheet-ator" value="${escapeHtml(npc.ator)}"></label>
        <label class="npc-field"><span>Retrato</span><input name="sheet-retrato" value="${escapeHtml(npc.retrato)}">
          <small>Caminho dentro do módulo. É a imagem do chat e do rail.</small></label>
        <label class="npc-field"><span>Formato do som</span>
          <select name="sheet-formato">
            <option value="ogg"${npc.formatoSom === "ogg" ? " selected" : ""}>ogg</option>
            <option value="mp3"${npc.formatoSom === "mp3" ? " selected" : ""}>mp3</option>
          </select><small>O Brizola usa mp3; o resto usa ogg.</small></label>
        <label class="npc-field"><span>Idioma das falas</span><input name="sheet-idioma" value="${escapeHtml(npc.idioma)}"></label>
      </div>`,
  );
}

/** 4 — categories, screens and the groups each screen lights up. */
function renderCategories(view: GeneratorView): string {
  const npc = currentNpc(view);
  if (!npc) {
    return panel(header("Mapa de categorias", "Escolhe um NPC no gestor."));
  }
  const tree = npc.categorias
    .map(
      (category) => `<div class="npc-branch">
        <div class="npc-branch__name">${escapeHtml(category.nome)}</div>
        <ul>${category.telas
          .map(
            (screen) => `<li><span>${escapeHtml(screen.nome)}</span><b>${screen.grupos
              .map((constant) => {
                const id = npc.grupos[constant];
                return `${escapeHtml(constant)} (${groupLineIds(npc, constant).length})`;
              })
              .join(", ")}</b></li>`,
          )
          .join("")}</ul>
      </div>`,
    )
    .join("");
  const orphan = Object.keys(npc.grupos).filter(
    (constant) =>
      !npc.categorias.some((category) =>
        category.telas.some((screen) => screen.grupos.includes(constant)),
      ),
  );
  return (
    panel(
      header(
        "Mapa de categorias",
        "Categoria abre Tela; a Tela acende Grupos de contexto.",
        `<button type="button" class="npc-btn" data-act="new-group">Novo grupo de contexto</button>
         <button type="button" class="npc-btn npc-btn--primary" data-act="new-category">Nova categoria</button>`,
      ) + `<div class="npc-tree">${tree || `<p class="npc-sub">Sem categorias. Cria a primeira.</p>`}</div>`,
    ) +
    panel(
      header("Grupos ainda sem tela", "Foram criados, mas nenhuma tela os acende.") +
        `<div class="npc-list">${
          orphan.length
            ? orphan
                .map(
                  (constant) => `<div class="npc-row"><div><div class="npc-row__id">${escapeHtml(constant)}</div>
                    <div class="npc-row__sub">grupo ${escapeHtml(npc.grupos[constant])} · ${groupLineIds(npc, constant).length} falas</div></div>
                    ${chip("sem tela", "warn")}</div>`,
                )
                .join("")
            : `<div class="npc-row"><div class="npc-row__sub">Todos os grupos estão pendurados numa tela.</div>${chip("ligado", "ok")}</div>`
        }</div>`,
    ) +
    panel(header("Regra da árvore", "Um grupo sem tela nunca é alcançado; uma tela sem grupo não diz nada."))
  );
}

export function renderAudioState(
  view: GeneratorView,
  npc: NpcData,
  lineId: number,
): string {
  if (!view.confirmedAudio.has(`${npc.nome}/${lineId}`)) {
    return chip("por confirmar", "warn");
  }
  return chip("ok", "ok");
}

export function renderSoundCell(view: GeneratorView, npc: NpcData, lineId: number): string {
  return `<td class="npc-path">${escapeHtml(soundPath(view.moduleId, npc, lineId))}</td>`;
}

export function renderCoreScreen(view: GeneratorView, screen: ScreenId): string {
  switch (screen) {
    case "config":
      return renderConfig(view);
    case "manager":
      return renderManager(view);
    case "sheet":
      return renderSheet(view);
    case "categories":
      return renderCategories(view);
    default:
      return "";
  }
}
