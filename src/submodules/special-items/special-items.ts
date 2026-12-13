/**
 * Submodule SpecialItems — the «Itens da campanha» button.
 *
 * One toolbar button in the scene controls. Modules register a menu through
 * `game.commonScripts.specialItems.register({ id, label, icon, entries })` and
 * this file draws the button, the menu list, the viewer (zoom, arrows, keyboard)
 * and the settings window that decides what is visible.
 *
 * Configuration lives in the module that owns the content, as JavaScript — the
 * component here knows nothing about any particular world.
 */

const MODULE_ID = "common-scripts-dnd5ed";
const ICON = `modules/${MODULE_ID}/scripts/assets/icone-itens-da-campanha.webp`;
const MENU_ID = "cs-special-items-menu";
const VIEWER_ID = "cs-special-items-viewer";
const SETTING = "visibility";
const BUTTON_LABEL = "Itens da campanha";

interface Entry {
  title: string;
  images: string[];
  thumbnails?: string[];
  zoom?: boolean;
}

interface Menu {
  id: string;
  label: string;
  icon?: string;
  zoom?: boolean;
  visible?: boolean;
  entries?: Entry[];
}

const registry = new Map<string, Menu>();

const STYLES = `
#scene-controls-layers [data-control="cs-special-items"] { padding: 0; display: flex; align-items: center; justify-content: center; }
#scene-controls-layers [data-control="cs-special-items"] img { width: 30px; height: 30px; display: block; object-fit: cover; border-radius: 4px; pointer-events: none; }

#${MENU_ID}, #${VIEWER_ID} {
  position: fixed; inset: 0; z-index: 100000; background: rgba(10, 9, 12, .92);
  display: flex; align-items: center; justify-content: center; color: #e8e2d2;
  font-family: "Signika", "Palatino Linotype", serif;
}
#${MENU_ID} .cs-shell, #${VIEWER_ID} .cs-shell {
  background: #17151b; border: 1px solid #3a3542; border-radius: 8px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, .8); display: flex; flex-direction: column; overflow: hidden;
}
#${MENU_ID} .cs-shell { width: min(90vw, 620px); max-height: 80vh; }
#${VIEWER_ID} .cs-shell { width: min(96vw, 1500px); height: min(94vh, 1000px); }
#${MENU_ID} header, #${VIEWER_ID} header {
  display: flex; align-items: center; gap: 12px; padding: 10px 14px;
  border-bottom: 1px solid #3a3542; background: #1d1a22;
}
#${MENU_ID} header img, #${VIEWER_ID} header img { width: 28px; height: 28px; border-radius: 4px; object-fit: cover; }
#${MENU_ID} header h2, #${VIEWER_ID} header h2 { margin: 0; font-size: 17px; flex: 1; letter-spacing: .3px; }
#${MENU_ID} button, #${VIEWER_ID} button {
  font-family: inherit; color: #e8e2d2; background: #262230; border: 1px solid #443e50;
  border-radius: 5px; padding: 6px 11px; cursor: pointer; font-size: 13px;
}
#${MENU_ID} button:hover, #${VIEWER_ID} button:hover { background: #332c40; }
#${MENU_ID} .cs-list { padding: 10px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; }
#${MENU_ID} .cs-entry { display: flex; align-items: center; justify-content: flex-start; gap: 12px; text-align: left; padding: 8px 12px; height: auto; line-height: 1.35; }
#${MENU_ID} .cs-entry > span { flex: 1; text-align: left; }
#${MENU_ID} .cs-entry img { width: 56px; height: 56px; flex: 0 0 auto; object-fit: contain; border-radius: 4px; background: #100e14; border: 1px solid #3a3542; }
#${MENU_ID} .cs-entry .cs-name { font-size: 17px; }
#${MENU_ID} .cs-entry .cs-count { font-size: 13px; opacity: .65; }
#${VIEWER_ID} .cs-stage { position: relative; flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; background: #100e14; padding: 8px; overflow: auto; }
#${VIEWER_ID} .cs-stage img { max-width: 100%; max-height: 100%; object-fit: contain; box-shadow: 0 6px 24px rgba(0, 0, 0, .7); }
#${VIEWER_ID} .cs-stage.zoomed { align-items: flex-start; justify-content: flex-start; }
#${VIEWER_ID} .cs-stage.zoomed img { max-width: none; max-height: none; width: 200%; cursor: grab; }
#${VIEWER_ID} .cs-stage:not(.zoomed) img { cursor: zoom-in; }
#${VIEWER_ID} .cs-arrow { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 64px; font-size: 22px; opacity: .75; }
#${VIEWER_ID} .cs-arrow:hover { opacity: 1; }
#${VIEWER_ID} .cs-prev { left: 10px; }
#${VIEWER_ID} .cs-next { right: 10px; }
#${VIEWER_ID} .cs-strip { display: flex; gap: 8px; padding: 10px 12px; overflow-x: auto; border-top: 1px solid #3a3542; background: #1b1820; }
#${VIEWER_ID} .cs-thumb { flex: 0 0 auto; width: 116px; padding: 6px; display: flex; flex-direction: column; gap: 5px; align-items: center; opacity: .7; }
#${VIEWER_ID} .cs-thumb.active { opacity: 1; box-shadow: 0 0 0 1px #c9a227 inset; border-color: #c9a227; }
#${VIEWER_ID} .cs-thumb img { width: 104px; height: 66px; object-fit: cover; border-radius: 3px; border: 1px solid #3a3542; }
#${VIEWER_ID} .cs-thumb span { font-size: 12px; white-space: nowrap; }
`;

function injectStyles(): void {
  if (document.getElementById("cs-special-items-styles")) return;
  const style = document.createElement("style");
  style.id = "cs-special-items-styles";
  style.textContent = STYLES;
  document.head.appendChild(style);
}

function el(tag: string, className?: string, html?: string): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (html !== undefined) node.innerHTML = html;
  return node;
}

function closeAll(): void {
  document.getElementById(VIEWER_ID)?.remove();
  document.getElementById(MENU_ID)?.remove();
}

function visibilityMap(): Record<string, boolean> {
  try {
    return (game as any).settings.get(MODULE_ID, SETTING) ?? {};
  } catch {
    return {};
  }
}

function isVisible(menu: Menu): boolean {
  const stored = visibilityMap()[menu.id];
  if (typeof stored === "boolean") return stored;
  return menu.visible !== false;
}

async function saveVisibility(draft: Map<string, boolean>): Promise<void> {
  const map: Record<string, boolean> = { ...visibilityMap() };
  for (const [id, value] of draft) map[id] = !!value;
  await (game as any).settings.set(MODULE_ID, SETTING, map);
  injectButton();
}

async function setVisible(id: string, visible: boolean): Promise<void> {
  await saveVisibility(new Map([[id, visible]]));
}

function preloadImages(urls: string[], onProgress?: (done: number, total: number) => void): Promise<void> {
  let done = 0;
  return Promise.all(urls.map((url) => new Promise<void>((resolve) => {
    const img = new Image();
    const finish = () => {
      done += 1;
      onProgress?.(done, urls.length);
      resolve();
    };
    img.onload = finish;
    img.onerror = finish;
    img.src = url;
  }))).then(() => undefined);
}

function isCached(url: string): boolean {
  const probe = new Image();
  probe.src = url;
  return probe.complete && probe.naturalWidth > 0;
}

function showLoading(menu: Menu, total: number): void {
  closeAll();
  injectStyles();
  const root = el("div");
  root.id = MENU_ID;
  root.dataset.loading = "1";
  root.innerHTML = `
    <div class="cs-shell" style="width:min(90vw,420px)">
      <header><img src="${menu.icon || ICON}" alt=""><h2>${menu.label}</h2></header>
      <div style="padding:18px 16px 20px;display:flex;flex-direction:column;gap:12px">
        <span>A preparar as plantas…</span>
        <div style="height:8px;background:#262230;border-radius:4px;overflow:hidden">
          <div class="cs-loading-bar" style="height:100%;width:0;background:#c9a227;transition:width .15s"></div>
        </div>
        <span class="cs-loading-count" style="font-size:12px;opacity:.7">0 / ${total}</span>
      </div>
    </div>`;
  document.body.appendChild(root);
}

function updateLoading(done: number, total: number): void {
  const root = document.getElementById(MENU_ID);
  if (!root || root.dataset.loading !== "1") return;
  const bar = root.querySelector<HTMLElement>(".cs-loading-bar");
  const count = root.querySelector<HTMLElement>(".cs-loading-count");
  if (bar) bar.style.width = `${Math.round((done / Math.max(1, total)) * 100)}%`;
  if (count) count.textContent = `${done} / ${total}`;
}

function hideLoading(): void {
  const root = document.getElementById(MENU_ID);
  if (root && root.dataset.loading === "1") root.remove();
}

function openViewer(menu: Menu, startIndex = 0): void {
  document.getElementById(MENU_ID)?.remove();
  document.getElementById(VIEWER_ID)?.remove();
  injectStyles();

  const entries = menu.entries ?? [];
  if (!entries.length) return;
  const first = Math.min(Math.max(startIndex, 0), entries.length - 1);

  const root = el("div");
  root.id = VIEWER_ID;
  root.innerHTML = `
    <div class="cs-shell">
      <header>
        <img src="${menu.icon || ICON}" alt="">
        <h2></h2>
        <button type="button" class="cs-zoom" title="Zoom (tecla + entra, 0 ou − sai)">Zoom</button>
        <button type="button" class="cs-close" title="Fechar">✕</button>
      </header>
      <div class="cs-stage">
        <button type="button" class="cs-arrow cs-prev" title="Anterior">‹</button>
        <img class="cs-image" src="" alt="">
        <button type="button" class="cs-arrow cs-next" title="Seguinte">›</button>
      </div>
      <div class="cs-strip"></div>
    </div>`;
  document.body.appendChild(root);

  const title = root.querySelector<HTMLElement>("h2")!;
  const image = root.querySelector<HTMLImageElement>(".cs-image")!;
  const stage = root.querySelector<HTMLElement>(".cs-stage")!;
  const strip = root.querySelector<HTMLElement>(".cs-strip")!;
  const zoomButton = root.querySelector<HTMLButtonElement>(".cs-zoom")!;
  const prev = root.querySelector<HTMLButtonElement>(".cs-prev")!;
  const next = root.querySelector<HTMLButtonElement>(".cs-next")!;
  let index = first;

  const thumbs = entries.map((entry, i) => {
    const button = el("button", "cs-thumb") as HTMLButtonElement;
    button.type = "button";
    button.innerHTML = `<img src="${(entry.thumbnails || entry.images || [])[0] || ""}" alt=""><span>${entry.title}</span>`;
    button.addEventListener("click", () => show(i));
    strip.appendChild(button);
    return button;
  });

  function show(nextIndex: number): void {
    index = Math.min(Math.max(nextIndex, 0), entries.length - 1);
    const entry = entries[index];
    const images = entry.images || [];
    image.src = images[0] || "";
    image.alt = entry.title;
    title.textContent = entry.title;
    stage.classList.remove("zoomed");
    const zoomable = entry.zoom !== false && images.length === 1;
    zoomButton.style.display = zoomable ? "" : "none";
    const multiple = entries.length > 1;
    prev.style.display = multiple && index > 0 ? "" : "none";
    next.style.display = multiple && index < entries.length - 1 ? "" : "none";
    thumbs.forEach((thumb, i) => thumb.classList.toggle("active", i === index));
    thumbs[index]?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  let drag: { x: number; y: number; left: number; top: number } | null = null;
  let dragMoved = false;

  function isZoomed(): boolean {
    return stage.classList.contains("zoomed");
  }

  function enterZoomAt(clientX: number, clientY: number): void {
    const rect = stage.getBoundingClientRect();
    const rx = rect.width ? (clientX - rect.left) / rect.width : 0.5;
    const ry = rect.height ? (clientY - rect.top) / rect.height : 0.5;
    stage.classList.add("zoomed");
    requestAnimationFrame(() => {
      stage.scrollLeft = Math.max(0, rx * image.offsetWidth - stage.clientWidth / 2);
      stage.scrollTop = Math.max(0, ry * image.offsetHeight - stage.clientHeight / 2);
    });
  }

  zoomButton.addEventListener("click", () => {
    if (isZoomed()) {
      stage.classList.remove("zoomed");
    } else {
      const rect = stage.getBoundingClientRect();
      enterZoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  });

  image.addEventListener("click", (event) => {
    if (zoomButton.style.display === "none" || dragMoved) return;
    if (isZoomed()) stage.classList.remove("zoomed");
    else enterZoomAt(event.clientX, event.clientY);
  });

  stage.addEventListener("pointerdown", (event) => {
    if (!isZoomed() || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
    dragMoved = false;
  });
  window.addEventListener("pointermove", (event) => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) dragMoved = true;
    stage.scrollLeft = drag.left - dx;
    stage.scrollTop = drag.top - dy;
  });
  window.addEventListener("pointerup", () => { drag = null; });

  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  root.querySelector(".cs-close")?.addEventListener("click", closeAll);
  root.addEventListener("click", (event) => { if (event.target === root) closeAll(); });

  window.addEventListener("keydown", (event) => {
    if (!document.getElementById(VIEWER_ID)) return;
    if (event.key === "Escape") return closeAll();

    const code = event.code || "";
    const leaveZoom = event.key === "0" || event.key === "-" || code === "Numpad0" || code === "NumpadSubtract";
    const enterZoom = event.key === "+" || event.key === "=" || code === "NumpadAdd" || code === "NumpadEqual";

    if (isZoomed()) {
      if (leaveZoom) {
        stage.classList.remove("zoomed");
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const step = 140;
      if (event.key === "ArrowLeft") { stage.scrollLeft -= step; event.preventDefault(); }
      else if (event.key === "ArrowRight") { stage.scrollLeft += step; event.preventDefault(); }
      else if (event.key === "ArrowUp") { stage.scrollTop -= step; event.preventDefault(); }
      else if (event.key === "ArrowDown") { stage.scrollTop += step; event.preventDefault(); }
      return;
    }

    if (enterZoom && zoomButton.style.display !== "none") {
      const rect = stage.getBoundingClientRect();
      enterZoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2);
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    if (event.key === "ArrowLeft") show(index - 1);
    else if (event.key === "ArrowRight") show(index + 1);
  });

  show(first);
}

async function openWithPreload(menu: Menu): Promise<void> {
  const urls = (menu.entries || []).map((entry) => (entry.images || [])[0]).filter(Boolean);
  if (!urls.length || urls.every(isCached)) {
    openViewer(menu, 0);
    return;
  }
  showLoading(menu, urls.length);
  await preloadImages(urls, updateLoading);
  hideLoading();
  openViewer(menu, 0);
}

function openMenu(): void {
  closeAll();
  injectStyles();
  const menus = [...registry.values()].filter(isVisible);
  if (!menus.length) {
    (ui as any).notifications?.warn("Não há itens da campanha para mostrar.");
    return;
  }

  const root = el("div");
  root.id = MENU_ID;
  root.innerHTML = `
    <div class="cs-shell">
      <header>
        <img src="${ICON}" alt="">
        <h2>Itens da campanha</h2>
        <button type="button" class="cs-close" title="Fechar">✕</button>
      </header>
      <div class="cs-list"></div>
    </div>`;
  document.body.appendChild(root);

  const list = root.querySelector<HTMLElement>(".cs-list")!;
  for (const menu of menus) {
    const button = el("button", "cs-entry") as HTMLButtonElement;
    button.type = "button";
    const count = (menu.entries || []).length;
    button.innerHTML = `<img src="${menu.icon || ICON}" alt=""><span><span class="cs-name">${menu.label}</span><br><span class="cs-count">${count} ${count === 1 ? "item" : "itens"}</span></span>`;
    button.addEventListener("click", () => { void openWithPreload(menu); });
    list.appendChild(button);
  }
  root.querySelector(".cs-close")?.addEventListener("click", closeAll);
  root.addEventListener("click", (event) => { if (event.target === root) closeAll(); });
}

function removeButton(): void {
  document.querySelectorAll("[data-control='cs-special-items']").forEach((node) => node.remove());
}

function injectButton(): void {
  injectStyles();
  const layers = document.getElementById("scene-controls-layers");
  if (!layers) return;
  if (![...registry.values()].some(isVisible)) {
    removeButton();
    return;
  }
  if (layers.querySelector("[data-control='cs-special-items']")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "control ui-control layer icon";
  button.dataset.action = "cs-special-items";
  button.dataset.control = "cs-special-items";
  button.setAttribute("aria-label", BUTTON_LABEL);
  button.setAttribute("data-tooltip", BUTTON_LABEL);
  button.innerHTML = `<img src="${ICON}" alt="">`;
  button.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openMenu();
  });
  layers.appendChild(button);
}

/** Settings window: one checkbox per registered menu, saved only on «Guardar». */
class VisibilityApp extends (foundry as any).applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cs-special-items-config",
    window: { title: "Taulukko — Itens da campanha", resizable: false },
    position: { width: 640, height: "auto" }
  };

  async _renderHTML(): Promise<HTMLElement> {
    const draft = new Map<string, boolean>();
    for (const menu of registry.values()) draft.set(menu.id, isVisible(menu));

    const wrap = document.createElement("div");
    wrap.style.cssText = "padding:12px 16px 14px;font-family:Signika,sans-serif;color:#e8e2d2";
    wrap.innerHTML =
      '<p style="margin:0 0 12px;opacity:.85">Marque o que deve aparecer no botão «Itens da campanha». ' +
      "Sem nada marcado, o botão não aparece. As alterações só ficam gravadas ao carregar em <strong>Guardar</strong>.</p>";

    if (!registry.size) {
      const empty = document.createElement("p");
      empty.innerHTML = "<em>Nenhum módulo registou itens da campanha.</em>";
      wrap.appendChild(empty);
      return wrap;
    }

    for (const menu of registry.values()) {
      const row = document.createElement("label");
      row.style.cssText = "display:flex;gap:10px;align-items:center;padding:7px 0;cursor:pointer";

      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = draft.get(menu.id) ?? true;
      box.addEventListener("change", () => draft.set(menu.id, box.checked));

      const icon = document.createElement("img");
      icon.src = menu.icon || ICON;
      icon.style.cssText = "width:30px;height:30px;object-fit:contain;border-radius:4px;border:1px solid #443e50;background:#100e14";

      const text = document.createElement("span");
      text.textContent = `${menu.label} (${(menu.entries || []).length})`;

      row.append(box, icon, text);
      wrap.appendChild(row);
    }

    const footer = document.createElement("div");
    footer.style.cssText = "display:flex;gap:8px;justify-content:flex-end;margin-top:16px;padding-top:12px;border-top:1px solid #3a3542";

    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent = "Cancelar";
    cancel.addEventListener("click", () => this.close());

    const save = document.createElement("button");
    save.type = "button";
    save.textContent = "Guardar";
    save.style.cssText = "background:#2c5136;border-color:#3f7a4f;font-weight:600";
    save.addEventListener("click", () => {
      void saveVisibility(draft).then(() => this.close());
    });

    footer.append(cancel, save);
    wrap.appendChild(footer);
    return wrap;
  }

  _replaceHTML(result: HTMLElement, content: HTMLElement): void {
    content.replaceChildren(result);
  }
}

const api = {
  register(menu: Menu) {
    if (!menu?.id) throw new Error("specialItems.register: id is required");
    registry.set(menu.id, { zoom: true, ...menu });
    injectButton();
    return api;
  },
  unregister(id: string) {
    registry.delete(id);
    injectButton();
  },
  list(): Menu[] {
    return [...registry.values()];
  },
  visible(): Menu[] {
    return [...registry.values()].filter(isVisible);
  },
  isVisible,
  setVisible,
  configClass: VisibilityApp,
  open: openMenu,
  openViewer,
  openWithPreload,
  close: closeAll
};

function registerSettings(): void {
  const settings = (game as any)?.settings;
  if (!settings) return;
  if (settings.settings?.has?.(`${MODULE_ID}.${SETTING}`)) {
    expose();
    return;
  }
  expose();
  settings.register(MODULE_ID, SETTING, {
    name: "Itens da campanha visíveis",
    scope: "world",
    config: false,
    type: Object,
    default: {}
  });
  settings.registerMenu(MODULE_ID, "specialItemsMenu", {
    name: "Taulukko — Itens da campanha",
    label: "Configurar",
    hint: "Escolhe quais itens da campanha aparecem no botão.",
    icon: "fas fa-list-check",
    type: VisibilityApp,
    restricted: true
  });
}

function expose(): void {
  const g = game as any;
  g.commonScripts = g.commonScripts || {};
  if (!g.commonScripts.specialItems) g.commonScripts.specialItems = api;
}

/** Entry point, called once from the module bootstrap. */
export function initSpecialItems(): void {
  expose();
  Hooks.once("init", registerSettings);
  if ((game as any)?.settings) registerSettings();
  Hooks.on("ready", injectButton);
  Hooks.on("renderSceneControls", injectButton);
  Hooks.on("canvasReady", injectButton);
  (window as any).CommonScriptsSpecialItems = api;
}
