import {
  NPC_DATABASE_VERSION,
  NpcDatabase,
  NpcData,
  emptyDatabase,
} from "./npc-generator-types";

export const NPC_DATABASE_SETTING = "npcSpecialDatabase";
export const NPC_GENERATOR_MENU = "npcSpecialGeneratorMenu";

/** The slice of foundry's settings API this generator needs. */
export interface SettingsHost {
  register(module: string, key: string, config: unknown): unknown;
  registerMenu(module: string, key: string, config: unknown): unknown;
  get(module: string, key: string): unknown;
  set(module: string, key: string, value: unknown): Promise<unknown>;
}

export interface MenuConfig {
  name: string;
  label: string;
  hint: string;
  icon: string;
  type: unknown;
  restricted: boolean;
}

/**
 * World-scoped storage of the generated NPCs, plus the GM-only menu entry in
 * the module configuration. Scope "world" is what makes every client read the
 * same NPCs; the menu itself is restricted to the master.
 */
export class NpcGeneratorStore {
  constructor(
    private readonly moduleId: string,
    private readonly settings: SettingsHost,
  ) {}

  register(menuType: unknown, parts: { setting: boolean; menu: boolean }): void {
    if (parts.setting) {
      this.settings.register(this.moduleId, NPC_DATABASE_SETTING, {
        name: "NPC Especial — dados",
        hint: "NPCs gerados pelo configurador. Guardado no mundo.",
        scope: "world",
        config: false,
        type: String,
        default: JSON.stringify(emptyDatabase()),
      });
    }
    if (!parts.menu) {
      return;
    }
    const menu: MenuConfig = {
      name: "NPC Especial — configurador",
      label: "Abrir configurador de NPCs",
      hint: "Cria NPCs especiais: categorias, telas, falas, áudio e combinações.",
      icon: "fa-solid fa-dragon",
      type: menuType,
      restricted: true,
    };
    this.settings.registerMenu(this.moduleId, NPC_GENERATOR_MENU, menu);
  }

  async load(): Promise<NpcDatabase> {
    const raw = this.settings.get(this.moduleId, NPC_DATABASE_SETTING);
    return parseDatabase(raw);
  }

  async save(database: NpcDatabase): Promise<void> {
    database.version = NPC_DATABASE_VERSION;
    await this.settings.set(
      this.moduleId,
      NPC_DATABASE_SETTING,
      JSON.stringify(database),
    );
  }

  async saveNpc(database: NpcDatabase, npc: NpcData): Promise<void> {
    const index = database.npcs.findIndex((entry) => entry.id === npc.id);
    if (index >= 0) {
      database.npcs[index] = npc;
    } else {
      database.npcs.push(npc);
    }
    await this.save(database);
  }
}

/** Tolerant parse: a broken setting must never break the settings page. */
export function parseDatabase(raw: unknown): NpcDatabase {
  if (typeof raw !== "string" || raw.trim() === "") {
    return emptyDatabase();
  }
  try {
    const parsed = JSON.parse(raw) as Partial<NpcDatabase>;
    const npcs = Array.isArray(parsed.npcs) ? parsed.npcs : [];
    return {
      version: parsed.version ?? NPC_DATABASE_VERSION,
      npcs: npcs.filter(isNpcLike) as NpcData[],
    };
  } catch (error) {
    return emptyDatabase();
  }
}

function isNpcLike(value: unknown): boolean {
  if (!value || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<NpcData>;
  return typeof candidate.id === "string" && typeof candidate.nome === "string";
}
