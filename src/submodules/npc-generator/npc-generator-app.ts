import { Log, injectController } from "taulukko-commons";
import {
  NpcCategoryData,
  NpcData,
  emptyNpc,
  slugify,
} from "./npc-generator-types";
import {
  checkGroupCreation,
  nextLineId,
  soundPath,
} from "./npc-generator-rules";
import { NpcGeneratorStore } from "./npc-generator-store";
import { parseImportedNpc, proveFidelity, serializeNpc } from "./npc-generator-export";
import {
  GeneratorView,
  SCREEN_IDS,
  ScreenId,
  currentNpc,
} from "./npc-generator-views-core";
import {
  ModalState,
  renderLineScreen,
  renderModal,
} from "./npc-generator-views-lines";
import { renderCoreScreen, renderRail } from "./npc-generator-views-core";

const MODULE_ID_FALLBACK = "common-scripts-dnd5ed";

/** ApplicationV2 in Foundry, a plain class when the module is unit tested. */
function applicationBase(): any {
  const api = (globalThis as any).foundry?.applications?.api;
  return api?.ApplicationV2 ?? class {};
}

/**
 * The configurator window: the eight screens of the approved prototype, all of
 * them reading and writing one world setting. GM only — the menu entry is
 * restricted and the window refuses to open for anybody else.
 */
export class NpcGeneratorApp extends applicationBase() {
  static DEFAULT_OPTIONS = {
    id: "npc-special-generator",
    tag: "div",
    classes: ["taulukko-dialog", "npc-generator"],
    window: {
      title: "NPC Especial — configurador",
      resizable: true,
      contentClasses: ["npc-generator__content"],
    },
    position: { width: 1180, height: 800 },
  };

  #view: GeneratorView | null = null;
  #modal: ModalState | null = null;
  #store: NpcGeneratorStore | null = null;
  #bound = false;
  #screen: ScreenId = "config";

  constructor(options: any = {}) {
    super(options);
  }

  static isGameMaster(): boolean {
    return (globalThis as any).game?.user?.isGM === true;
  }

  /** Opens the window, refusing silently for a player. */
  static open(): void {
    if (!NpcGeneratorApp.isGameMaster()) {
      return;
    }
    const app = new NpcGeneratorApp();
    (app as any).render({ force: true });
  }

  async _prepareContext(): Promise<GeneratorView> {
    if (!this.#view) {
      await this.#load();
    }
    return this.#view as GeneratorView;
  }

  async #load(): Promise<void> {
    const logger = this.#resolveLogger();
    const gameContext = (globalThis as any).game;
    const commonModule = injectController.has("CommonModule")
      ? (injectController.resolve("CommonModule") as any)
      : undefined;
    const moduleId = commonModule?.name ?? MODULE_ID_FALLBACK;
    this.#store = new NpcGeneratorStore(moduleId, gameContext.settings);
    const database = await this.#store.load();
    this.#view = {
      database,
      npcIndex: 0,
      openGroup: Object.keys(database.npcs[0]?.grupos ?? {})[0] ?? "",
      exported: "",
      proof: null,
      confirmedAudio: new Set<string>(),
      moduleId,
    };
    logger?.debug?.("NPC generator loaded", database.npcs.length);
  }

  #resolveLogger(): Log | undefined {
    return injectController.has("CommonLogguer")
      ? (injectController.resolve("CommonLogguer") as Log)
      : undefined;
  }

  async _renderHTML(context: GeneratorView): Promise<HTMLElement> {
    const root = document.createElement("div");
    root.className = "npc-generator__root";
    // A player never gets the configurator: the menu entry is restricted and
    // the window itself renders empty for anybody who is not the master.
    if (!NpcGeneratorApp.isGameMaster()) {
      return root;
    }
    root.innerHTML = this.#compose(context);
    return root;
  }

  async _replaceHTML(result: HTMLElement, content: HTMLElement): Promise<void> {
    content.replaceChildren(result);
  }

  _onRender(): void {
    if (!this.#bound) {
      this.#bind();
      this.#bound = true;
    }
  }

  /** Re-renders after a mutation, without waiting for Foundry's cycle. */
  async #refresh(): Promise<void> {
    if (!this.#view) {
      await this.#load();
    }
    (this as any).render();
  }

  #compose(view: GeneratorView): string {
    const modal = this.#modal ? `<div class="npc-overlay">${renderModal(view, this.#modal)}</div>` : "";
    return `${modal}${renderRail(this.#screen)}<main class="npc-main">${this.#screenHtml(view)}</main>`;
  }

  #screenHtml(view: GeneratorView): string {
    const core = renderCoreScreen(view, this.#screen);
    return core || renderLineScreen(view, this.#screen);
  }

  #bind(): void {
    const element = (this as any).element as HTMLElement | undefined;
    if (!element) {
      return;
    }
    element.addEventListener("click", (event) => {
      const target = event.target as HTMLElement;
      const screenButton = target.closest("[data-screen]") as HTMLElement | null;
      if (screenButton) {
        this.#screen = screenButton.dataset.screen as ScreenId;
        void this.#openScreen(this.#screen);
        return;
      }
      const modalButton = target.closest("[data-modal]") as HTMLElement | null;
      if (modalButton) {
        const kind = modalButton.dataset.modal;
        if (kind === "save") {
          void this.#saveModal();
        } else if (kind === "pick-file") {
          void this.#pickFile();
        } else {
          this.#modal = null;
          void this.#refresh();
        }
        return;
      }
      const action = target.closest("[data-act]") as HTMLElement | null;
      if (action) {
        void this.#handleAction(action.dataset.act as string, action);
      }
    });
    element.addEventListener("change", (event) => {
      const target = event.target as HTMLSelectElement;
      if (target.name === "open-group" && this.#view) {
        this.#view.openGroup = target.value;
        void this.#showLines();
      }
    });
  }

  /** Screens that talk about sound confirm the files before showing them. */
  async #openScreen(screen: ScreenId): Promise<void> {
    if (screen === "lines" || screen === "review" || screen === "export") {
      await this.#refreshAudio();
    }
    void this.#refresh();
  }

  async #showLines(): Promise<void> {
    await this.#refreshAudio();
    void this.#refresh();
  }

  /** A destructive action is confirmed, never silent. */
  async #confirm(message: string): Promise<boolean> {
    const api = (globalThis as any).foundry?.applications?.api?.DialogV2;
    if (api?.confirm) {
      try {
        return Boolean(
          await api.confirm({ window: { title: "Confirmar" }, content: `<p>${message}</p>` }),
        );
      } catch (error) {
        return false;
      }
    }
    return Boolean((globalThis as any).confirm?.(message));
  }

  #readInput(name: string): string {
    const element = (this as any).element as HTMLElement;
    const input = element.querySelector(`[name="${name}"]`) as
      | HTMLInputElement
      | HTMLTextAreaElement
      | HTMLSelectElement
      | null;
    return input?.value?.trim() ?? "";
  }

  async #handleAction(act: string, element: HTMLElement): Promise<void> {
    const view = this.#view;
    if (!view) {
      return;
    }
    const npc = currentNpc(view);
    switch (act) {
      case "go-config":
        this.#screen = "config";
        break;
      case "open-manager":
        this.#screen = "manager";
        break;
      case "open-generator": {
        const index = Number(element.dataset.index ?? "0");
        view.npcIndex = index;
        view.openGroup = Object.keys(view.database.npcs[index]?.grupos ?? {})[0] ?? "";
        view.exported = "";
        view.proof = null;
        this.#screen = "sheet";
        break;
      }
      case "toggle-active": {
        const index = Number(element.dataset.index ?? "0");
        const target = view.database.npcs[index];
        if (target) {
          target.ativo = !target.ativo;
          await this.#store?.save(view.database);
        }
        break;
      }
      case "remove-npc": {
        const index = Number(element.dataset.index ?? "0");
        const target = view.database.npcs[index];
        if (target && (await this.#confirm(`Remover o NPC «${target.nome}»?`))) {
          view.database.npcs.splice(index, 1);
          view.npcIndex = Math.max(0, Math.min(view.npcIndex, view.database.npcs.length - 1));
          view.openGroup = Object.keys(view.database.npcs[view.npcIndex]?.grupos ?? {})[0] ?? "";
          view.exported = "";
          view.proof = null;
          await this.#store?.save(view.database);
        }
        break;
      }
      case "save-sheet": {
        if (!npc) {
          break;
        }
        npc.nome = this.#readInput("sheet-nome") || npc.nome;
        npc.ator = this.#readInput("sheet-ator");
        npc.retrato = this.#readInput("sheet-retrato");
        npc.formatoSom = this.#readInput("sheet-formato") || npc.formatoSom;
        npc.idioma = this.#readInput("sheet-idioma");
        await this.#store?.save(view.database);
        break;
      }
      case "new-npc":
      case "new-group":
      case "new-category":
      case "new-line":
      case "new-combination":
      case "import-npc":
        await this.#openModal({
          npc: "npc",
          "new-npc": "npc",
          "new-group": "group",
          "new-category": "category",
          "new-line": "line",
          "new-combination": "combination",
          "import-npc": "import",
        }[act] as ModalState["kind"]);
        return;
      case "export-npc":
        if (npc) {
          view.exported = serializeNpc(npc);
        }
        break;
      case "prove-fidelity":
        if (npc) {
          view.proof = proveFidelity(npc);
        }
        break;
      case "recheck":
        await this.#refreshAudio();
        break;
      default:
        break;
    }
    void this.#refresh();
  }

  async #openModal(kind: ModalState["kind"] | undefined): Promise<void> {
    if (!kind) {
      return;
    }
    this.#modal = { kind };
    if (kind === "line" || kind === "combination") {
      await this.#refreshAudio();
    }
    void this.#refresh();
  }

  async #pickFile(): Promise<void> {
    const api = (globalThis as any).foundry?.applications?.apps?.FilePicker;
    const moduleId = this.#view?.moduleId ?? MODULE_ID_FALLBACK;
    if (!api?.implementation) {
      return;
    }
    const picker = new api.implementation({
      type: "text",
      current: `modules/${moduleId}/npcs`,
      callback: async (path: string) => {
        try {
          const response = await fetch(path, { cache: "no-store" });
          if (!response.ok) {
            return;
          }
          const text = await response.text();
          const element = (this as any).element as HTMLElement | undefined;
          const area = element?.querySelector(
            '[name="import-json"]',
          ) as HTMLTextAreaElement | null;
          if (area) {
            area.value = text;
          }
        } catch (error) {
          this.#resolveLogger()?.debug?.("import file picker failed", path);
        }
      },
    });
    (picker as any).browse?.();
  }

  async #saveModal(): Promise<void> {
    const view = this.#view;
    const modal = this.#modal;
    if (!view || !modal) {
      return;
    }
    const npc = currentNpc(view);
    const fail = (message: string) => {
      this.#modal = { kind: modal.kind, error: message };
      void this.#refresh();
    };

    if (modal.kind === "npc") {
      const nome = this.#readInput("npc-name") || "NPC sem nome";
      const created = emptyNpc(nome);
      let id = created.id;
      let suffix = 2;
      while (view.database.npcs.some((entry) => entry.id === id)) {
        id = `${created.id}-${suffix}`;
        suffix += 1;
      }
      created.id = id;
      created.ator = this.#readInput("npc-actor") || nome;
      created.idioma = this.#readInput("npc-language") || "pt-BR";
      created.formatoSom = this.#readInput("npc-format") || "ogg";
      view.database.npcs.push(created);
      view.npcIndex = view.database.npcs.length - 1;
      view.openGroup = "";
      await this.#store?.save(view.database);
      this.#modal = null;
      this.#screen = "sheet";
      void this.#refresh();
      return;
    }

    if (modal.kind === "import") {
      try {
        const imported = parseImportedNpc(this.#readInput("import-json"));
        if (view.database.npcs.some((entry) => entry.id === imported.id)) {
          fail(`já existe um NPC com o id «${imported.id}» — muda o id no JSON`);
          return;
        }
        view.database.npcs.push(imported);
        view.npcIndex = view.database.npcs.length - 1;
        view.openGroup = Object.keys(imported.grupos)[0] ?? "";
        await this.#store?.save(view.database);
        this.#modal = null;
        this.#screen = "manager";
        void this.#refresh();
      } catch (error) {
        fail((error as Error).message);
      }
      return;
    }

    if (!npc) {
      fail("Escolhe primeiro um NPC no gestor.");
      return;
    }

    if (modal.kind === "group") {
      const constant = this.#readInput("group-constant").toUpperCase();
      const number = Number(this.#readInput("group-number"));
      const check = checkGroupCreation(npc, { constant, number });
      if (!check.ok) {
        fail(check.message);
        return;
      }
      npc.grupos[constant] = String(number);
      npc.groupToLines[String(number)] = "";
      view.openGroup = constant;
      await this.#store?.save(view.database);
      this.#modal = null;
      this.#screen = "lines";
      void this.#refresh();
      return;
    }

    if (modal.kind === "category") {
      const nome = this.#readInput("category-name") || "Categoria sem nome";
      const screenName = this.#readInput("category-screen");
      const group = this.#readInput("category-group");
      const category: NpcCategoryData = {
        nome,
        telas: screenName
          ? [{ nome: screenName, grupos: group ? [group] : [] }]
          : [],
      };
      npc.categorias.push(category);
      await this.#store?.save(view.database);
      this.#modal = null;
      this.#screen = "categories";
      void this.#refresh();
      return;
    }

    if (modal.kind === "line") {
      const text = this.#readInput("line-text");
      const id = Number(this.#readInput("line-id") || nextLineId(npc));
      if (!text) {
        fail("A fala precisa de texto.");
        return;
      }
      if (!Number.isInteger(id) || id <= 0) {
        fail("O id tem de ser inteiro e maior que zero.");
        return;
      }
      const groupId = npc.grupos[view.openGroup];
      if (!groupId) {
        fail("Abre um grupo antes de acrescentar a fala.");
        return;
      }
      npc.lines[String(id)] = text;
      const current = npc.groupToLines[groupId] ?? "";
      npc.groupToLines[groupId] = current ? `${current};${id}` : String(id);
      await this.#store?.save(view.database);
      this.#modal = null;
      this.#screen = "lines";
      void this.#refresh();
      return;
    }

    if (modal.kind === "combination") {
      const first = this.#readInput("combination-first");
      const second = this.#readInput("combination-second");
      const line = this.#readInput("combination-line");
      if (!first || !second || first === second) {
        fail("As duas condições têm de ser diferentes.");
        return;
      }
      const key = [npc.grupos[first], npc.grupos[second]]
        .sort((left, right) => Number(left) - Number(right))
        .join(";");
      npc.groupToLines[key] = line;
      await this.#store?.save(view.database);
      this.#modal = null;
      this.#screen = "groups";
      void this.#refresh();
      return;
    }

    this.#modal = null;
    void this.#refresh();
  }

  /** Confirms which sound files exist, so «por confirmar» becomes a fact. */
  async #refreshAudio(): Promise<void> {
    const view = this.#view;
    const npc = view ? currentNpc(view) : undefined;
    if (!view || !npc) {
      return;
    }
    const ids = new Set<number>();
    Object.values(npc.groupToLines).forEach((raw) =>
      raw
        .split(";")
        .filter(Boolean)
        .forEach((id) => ids.add(Number(id))),
    );
    await Promise.all(
      [...ids].map(async (id) => {
        const key = `${npc.nome}/${id}`;
        if (view.confirmedAudio.has(key)) {
          return;
        }
        try {
          const response = await fetch(soundPath(view.moduleId, npc, id), {
            method: "HEAD",
          });
          if (response.ok) {
            view.confirmedAudio.add(key);
          }
        } catch (error) {
          this.#resolveLogger()?.debug?.("sound check failed", key);
        }
      }),
    );
  }
}

export { SCREEN_IDS, slugify };
