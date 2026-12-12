import { Log, injectController } from "taulukko-commons";
import { SubModuleBase } from "../sub-module-base";
import { NpcGeneratorApp } from "./npc-generator-app";
import { NpcGeneratorStore, SettingsHost } from "./npc-generator-store";

const MODULE_ID = "common-scripts-dnd5ed";
const STYLE_ID = "taulukko-npc-generator-style";
const STYLE_HREF = "modules/common-scripts-dnd5ed/scripts/styles/npc-generator.css";

/**
 * Loads the configurator stylesheet once per session. Injected at runtime
 * because the module manifest only relists styles after a Foundry restart
 * (same R10 cache-bypass used by the dialog styles).
 */
function ensureStyle(): void {
  try {
    if (document.getElementById(STYLE_ID)) {
      return;
    }
    const style = document.createElement("style");
    style.id = STYLE_ID;
    document.head.appendChild(style);
    fetch(`${STYLE_HREF}?t=${Date.now()}`, { cache: "reload" })
      .then((response) => (response.ok ? response.text() : ""))
      .then((css) => {
        if (css) {
          style.textContent = css;
        }
      })
      .catch(() => {});
  } catch (error) {
    // The style is cosmetic; a failure here must never block the submodule.
  }
}

/** The foundry settings API, or undefined while the module is unit tested. */
function foundrySettings(): SettingsHost | undefined {
  return (globalThis as any).game?.settings as SettingsHost | undefined;
}

const SETTING_KEY = `${MODULE_ID}.npcSpecialDatabase`;
const MENU_KEY = `${MODULE_ID}.npcSpecialGeneratorMenu`;

function registeredMap(name: string): Map<string, unknown> | undefined {
  const map = (globalThis as any).game?.settings?.[name];
  return map instanceof Map ? map : undefined;
}

/**
 * R12 — the Special NPC configurator as a submodule.
 *
 * Its only job is the entry point: one world setting with the NPC registry and
 * one menu entry in the module configuration, restricted to the master. The
 * window itself is NpcGeneratorApp.
 */
export class NpcGenerator extends SubModuleBase {
  #attempts = 0;

  constructor() {
    super();
    // The submodule chain awaits each earlier submodule before reaching this
    // one, and a stalled sibling leaves the configurator invisible (measured
    // 2026-12-12). Registering from the constructor takes it out of that queue.
    this.#startRegistration();
  }

  protected async initHooks(): Promise<void> {
    this.#startRegistration();
  }

  protected async waitReady(): Promise<void> {
    ensureStyle();
    const logger = injectController.has("CommonLogguer")
      ? (injectController.resolve("CommonLogguer") as Log)
      : undefined;
    logger?.debug?.("NPC generator submodule ready");
  }

  /**
   * Registers the setting and the GM-only menu entry, retrying while
   * `game.settings` does not exist yet — the module scripts load in an order
   * this code does not control.
   */
  #startRegistration(): void {
    ensureStyle();
    const attempt = () => this.#registerSettings();
    attempt();
    if (typeof Hooks !== "undefined") {
      Hooks.once("init", attempt);
      Hooks.once("ready", attempt);
    }
    const retry = () => {
      this.#attempts += 1;
      if (this.#registerSettings() || this.#attempts > 40) {
        return;
      }
      (globalThis as any).setTimeout?.(retry, 500);
    };
    (globalThis as any).setTimeout?.(retry, 500);
  }

  /** Registers the setting and the GM-only menu once; true when both exist. */
  #registerSettings(): boolean {
    const settings = foundrySettings();
    if (!settings) {
      return false;
    }
    const settingPresent = registeredMap("settings")?.has(SETTING_KEY) === true;
    const menuPresent = registeredMap("menus")?.has(MENU_KEY) === true;
    if (settingPresent && menuPresent) {
      return true;
    }
    try {
      new NpcGeneratorStore(MODULE_ID, settings).register(NpcGeneratorApp, {
        setting: !settingPresent,
        menu: !menuPresent,
      });
    } catch (error) {
      return false;
    }
    return registeredMap("settings")?.has(SETTING_KEY) === true;
  }
}
