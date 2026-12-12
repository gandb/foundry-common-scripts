import {
  NpcData,
  combinationKeys,
  combinationLineIds,
  groupLineIds,
} from "./npc-generator-types";
import {
  nextGroupNumber,
  nextLineId,
  validateNpc,
} from "./npc-generator-rules";
import {
  GeneratorView,
  ScreenId,
  chip,
  currentNpc,
  escapeHtml,
  header,
  panel,
  renderAudioState,
  renderSoundCell,
} from "./npc-generator-views-core";

/** 5 — the lines of one group. */
function renderLines(view: GeneratorView): string {
  const npc = currentNpc(view);
  if (!npc) {
    return panel(header("Falas do grupo", "Escolhe um NPC no gestor."));
  }
  const constants = Object.keys(npc.grupos);
  const options = constants
    .map(
      (constant) =>
        `<option value="${escapeHtml(constant)}"${constant === view.openGroup ? " selected" : ""}>${escapeHtml(constant)} — grupo ${escapeHtml(npc.grupos[constant])}</option>`,
    )
    .join("");
  const ids = groupLineIds(npc, view.openGroup);
  const rows = ids.length
    ? ids
        .map(
          (id) => `<tr><td class="npc-num">${id}</td>
            <td>${npc.lines[String(id)] ? escapeHtml(npc.lines[String(id)]) : chip("sem texto", "bad")}</td>
            ${renderSoundCell(view, npc, id)}
            <td>${renderAudioState(view, npc, id)}</td></tr>`,
        )
        .join("")
    : `<tr><td colspan="4">${chip("grupo vazio", "bad")}</td></tr>`;
  return panel(
    header(
      "Falas do grupo",
      "Cada fala é um id e um texto; o áudio deduz-se do id.",
      `<button type="button" class="npc-btn npc-btn--primary" data-act="new-line">Acrescentar fala</button>`,
    ) +
      `<label class="npc-field npc-field--narrow"><span>Grupo aberto</span>
        <select name="open-group">${options || `<option value="">— sem grupos —</option>`}</select></label>
      <table class="npc-table"><thead><tr><th class="npc-num">Id</th><th>Texto</th><th>Caminho do som</th><th>Áudio</th></tr></thead>
      <tbody>${rows}</tbody></table>`,
  );
}

/** 6 — constants and the combinations that beat the generic line. */
function renderGroups(view: GeneratorView): string {
  const npc = currentNpc(view);
  if (!npc) {
    return panel(header("Grupos e combinações", "Escolhe um NPC no gestor."));
  }
  const rows = Object.keys(npc.grupos)
    .map((constant) => {
      const ids = groupLineIds(npc, constant);
      return `<tr><td>${escapeHtml(constant)}</td><td class="npc-num">${escapeHtml(npc.grupos[constant])}</td>
        <td class="npc-num">${ids.length}</td>
        <td class="npc-path">${escapeHtml(ids.slice(0, 4).join(";"))}${ids.length > 4 ? "…" : ""}</td></tr>`;
    })
    .join("");
  const combos = combinationKeys(npc)
    .map((key) => {
      const names = key
        .split(";")
        .map((id) => Object.keys(npc.grupos).find((constant) => npc.grupos[constant] === id) ?? id)
        .join(" + ");
      return `<div class="npc-row"><div><div class="npc-row__id">${escapeHtml(key)}</div>
        <div class="npc-row__sub">${escapeHtml(names)}</div></div>
        ${chip(`fala ${combinationLineIds(npc, key).join(";") || "—"}`, "ok")}</div>`;
    })
    .join("");
  return (
    panel(
      header(
        "Grupos e combinações",
        "A constante é o nome; o número é o que o runtime sorteia.",
        `<button type="button" class="npc-btn" data-act="new-combination">Nova combinação</button>`,
      ) +
        `<table class="npc-table"><thead><tr><th>Constante</th><th class="npc-num">Id</th><th class="npc-num">Falas</th><th>Primeiras falas</th></tr></thead>
        <tbody>${rows || `<tr><td colspan="4">${chip("sem grupos", "bad")}</td></tr>`}</tbody></table>`,
    ) +
    panel(
      header("Combinações", "Quando duas condições acontecem juntas, a combinação ganha à fala genérica.") +
        `<div class="npc-list">${combos || `<div class="npc-row"><div class="npc-row__sub">Nenhuma combinação — a fala genérica cobre todas.</div>${chip("vazio")}</div>`}</div>`,
    )
  );
}

/** 7 — what has to be fixed before exporting. */
function renderReview(view: GeneratorView): string {
  const npc = currentNpc(view);
  if (!npc) {
    return panel(header("Revisão", "Escolhe um NPC no gestor."));
  }
  const issues = validateNpc(npc, { confirmedAudio: view.confirmedAudio });
  const rows = issues.length
    ? issues
        .map(
          (issue) => `<div class="npc-row"><div class="npc-row__sub">${escapeHtml(issue.text)}</div>
            ${chip(issue.severity === "error" ? "erro" : "aviso", issue.severity === "error" ? "bad" : "warn")}</div>`,
        )
        .join("")
    : `<div class="npc-row"><div class="npc-row__sub">Nada em falta.</div>${chip("limpo", "ok")}</div>`;
  return panel(
    header(
      "Revisão",
      `${issues.length} ponto(s) a resolver antes de exportar.`,
      `<button type="button" class="npc-btn npc-btn--primary" data-act="recheck">Reexaminar</button>`,
    ) + `<div class="npc-list">${rows}</div>`,
  );
}

/** 8 — the JSON contract and the fidelity proof. */
function renderExport(view: GeneratorView): string {
  const npc = currentNpc(view);
  if (!npc) {
    return panel(header("Exportar e importar", "Escolhe um NPC no gestor."));
  }
  const proof = view.proof;
  const proofBox = proof
    ? `<div class="npc-proof ${proof.equal ? "npc-proof--ok" : "npc-proof--bad"}">
        <b>${proof.equal ? "diff zero — o configurador reproduziu o NPC ponto a ponto" : "diferenças encontradas"}</b>
        <span>${proof.lines} linhas comparadas · ${proof.differences.length} diferença(s)</span>
        ${proof.differences
          .slice(0, 8)
          .map((line) => `<code>${escapeHtml(line)}</code>`)
          .join("")}
      </div>`
    : `<p class="npc-sub">Corre a prova para comparar o NPC com a sua cópia.</p>`;
  return (
    panel(
      header(
        "Exportar e importar",
        "O JSON é o contrato; a prova de fidelidade fecha o R12.",
        `<button type="button" class="npc-btn" data-act="export-npc">Exportar ${escapeHtml(npc.nome)}</button>
         <button type="button" class="npc-btn" data-act="import-npc">Importar JSON</button>
         <button type="button" class="npc-btn npc-btn--primary" data-act="prove-fidelity">Provar fidelidade</button>`,
      ) + `<pre class="npc-json">${view.exported ? escapeHtml(view.exported) : "Exporta para ver o JSON."}</pre>`,
    ) + panel(header("Prova de fidelidade", "O NPC é exportado, uma cópia é criada a partir desse JSON, e os dois exports são comparados linha a linha.") + proofBox)
  );
}

export function renderLineScreen(view: GeneratorView, screen: ScreenId): string {
  switch (screen) {
    case "lines":
      return renderLines(view);
    case "groups":
      return renderGroups(view);
    case "review":
      return renderReview(view);
    case "export":
      return renderExport(view);
    default:
      return "";
  }
}

export type ModalKind =
  | "group"
  | "category"
  | "line"
  | "combination"
  | "npc"
  | "import";

export interface ModalState {
  kind: ModalKind;
  error?: string;
}

const MODAL_TITLES: Record<ModalKind, string> = {
  group: "Novo grupo de contexto",
  category: "Nova categoria",
  line: "Acrescentar fala",
  combination: "Nova combinação",
  npc: "Novo NPC",
  import: "Importar JSON",
};

function errorBox(error?: string): string {
  return error ? `<div class="npc-proof npc-proof--bad"><b>${escapeHtml(error)}</b></div>` : "";
}

function groupModal(npc: NpcData, error?: string): string {
  return `<p>É a condição que faz o NPC falar. O nome é a constante; o número é o que o runtime sorteia.</p>
    <div class="npc-grid">
      <label class="npc-field"><span>Nome da constante</span><input name="group-constant" placeholder="Ex.: IN_SWAMP"><small>Só maiúsculas, números e _.</small></label>
      <label class="npc-field"><span>Número</span><input name="group-number" value="${nextGroupNumber(npc)}"><small>Não pode repetir um número já usado.</small></label>
    </div>${errorBox(error)}`;
}

function categoryModal(npc: NpcData, error?: string): string {
  const options = Object.keys(npc.grupos)
    .map((constant) => `<option value="${escapeHtml(constant)}">${escapeHtml(constant)} (${escapeHtml(npc.grupos[constant])})</option>`)
    .join("");
  return `<p>Uma categoria abre telas; cada tela acende grupos de contexto.</p>
    <label class="npc-field"><span>Nome da categoria</span><input name="category-name" placeholder="Ex.: Viagem e Estradas"></label>
    <label class="npc-field"><span>Primeira tela (opcional)</span><input name="category-screen" placeholder="Ex.: A caminho"></label>
    <label class="npc-field"><span>Grupo de contexto dessa tela (opcional)</span>
      <select name="category-group"><option value="">— nenhum —</option>${options}</select></label>${errorBox(error)}`;
}

function lineModal(npc: NpcData, openGroup: string, error?: string): string {
  const groupId = npc.grupos[openGroup] ?? "";
  return `<p>Grupo ${escapeHtml(openGroup)} (id ${escapeHtml(groupId)}) · o id sugerido é ${nextLineId(npc)}.</p>
    <label class="npc-field"><span>Texto da fala</span><textarea name="line-text" rows="3" placeholder="O que o NPC diz nesta situação"></textarea></label>
    <label class="npc-field"><span>Id</span><input name="line-id" value="${nextLineId(npc)}"><small>O som esperado deriva deste id e do nome.</small></label>${errorBox(error)}`;
}

function combinationModal(npc: NpcData, error?: string): string {
  const groups = Object.keys(npc.grupos)
    .map((constant) => `<option value="${escapeHtml(constant)}">${escapeHtml(constant)}</option>`)
    .join("");
  const lines = Object.entries(npc.lines)
    .map(([id, text]) => `<option value="${escapeHtml(id)}">${escapeHtml(id)} — ${escapeHtml(text.slice(0, 48))}</option>`)
    .join("");
  return `<p>Quando as duas condições acontecem juntas, esta fala ganha à genérica.</p>
    <div class="npc-grid">
      <label class="npc-field"><span>Primeira condição</span><select name="combination-first">${groups}</select></label>
      <label class="npc-field"><span>Segunda condição</span><select name="combination-second">${groups}</select></label>
    </div>
    <label class="npc-field"><span>Fala específica</span><select name="combination-line">${lines}</select></label>${errorBox(error)}`;
}

function npcModal(error?: string): string {
  return `<p>Começa vazio: identidade primeiro, falas depois.</p>
    <div class="npc-grid">
      <label class="npc-field"><span>Nome</span><input name="npc-name" placeholder="Ex.: Kalid"></label>
      <label class="npc-field"><span>Ator no Foundry</span><input name="npc-actor" placeholder="Ex.: Kalid"></label>
      <label class="npc-field"><span>Idioma</span><input name="npc-language" value="pt-BR"></label>
      <label class="npc-field"><span>Formato do som</span><select name="npc-format"><option>ogg</option><option>mp3</option></select></label>
    </div>${errorBox(error)}`;
}

function importModal(error?: string): string {
  return `<p>O JSON exportado por este configurador entra de volta tal e qual. Podes colar o texto ou carregar um ficheiro do módulo.</p>
    <div class="npc-actions"><button type="button" class="npc-btn" data-modal="pick-file">Carregar ficheiro</button></div>
    <label class="npc-field"><span>JSON do NPC</span><textarea name="import-json" rows="8" placeholder='{"id": "kalid", "nome": "Kalid", ...}'></textarea></label>${errorBox(error)}`;
}

export function renderModal(view: GeneratorView, modal: ModalState): string {
  const npc = currentNpc(view);
  const title = MODAL_TITLES[modal.kind];
  let body = "";
  if (modal.kind === "npc") {
    body = npcModal(modal.error);
  } else if (modal.kind === "import") {
    body = importModal(modal.error);
  } else if (!npc) {
    body = errorBox("Escolhe primeiro um NPC no gestor.");
  } else if (modal.kind === "group") {
    body = groupModal(npc, modal.error);
  } else if (modal.kind === "category") {
    body = categoryModal(npc, modal.error);
  } else if (modal.kind === "line") {
    body = lineModal(npc, view.openGroup, modal.error);
  } else if (modal.kind === "combination") {
    body = combinationModal(npc, modal.error);
  } else {
    body = importModal(modal.error);
  }
  return `<div class="npc-modal" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
    <h2>${escapeHtml(title)}</h2>
    ${body}
    <div class="npc-actions npc-actions--end">
      <button type="button" class="npc-btn npc-btn--quiet" data-modal="cancel">Cancelar</button>
      <button type="button" class="npc-btn npc-btn--primary" data-modal="save">Guardar</button>
    </div>
  </div>`;
}
