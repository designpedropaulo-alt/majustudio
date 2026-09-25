import type { IdentityVariant, LibraryAsset } from "./library";

export type DnaSectionKey = "face" | "skin" | "hair" | "body" | "proportions" | "fixed";
export type DnaAuthorityVariant = Exclude<IdentityVariant, "identity_board">;

export type DnaTraits = {
  face: { shape: string; eyes: string; brows: string; nose: string; lips: string };
  skin: { tone: string; undertone: string; freckles: string; texture: string };
  hair: { base: string; roots: string; highlights: string; hairstyleRule: string };
  body: { build: string; definition: string; torso: string; waist: string };
  proportions: { legs: string; hips: string; thighs: string; bust: string };
  fixed: { tattoos: string; jewelry: string; phone: string; beautyFilter: string };
};

export type DnaAuthorityIds = Record<DnaAuthorityVariant, string | null> & { identity_board?: never };
export type DnaAuthorities = Record<DnaAuthorityVariant, LibraryAsset | null> & { identity_board?: never };

export type DnaProfile = {
  id: "maju";
  name: "MAJU";
  traits: DnaTraits;
  rules: string[];
  authorities: DnaAuthorities;
  updatedAt: string;
};

export type DnaHistoryEntry = {
  id: string;
  createdAt: string;
};

export const DEFAULT_DNA_TRAITS: DnaTraits = {
  face: {
    shape: "Oval, queixo suave",
    eyes: "Verde-avelã, levemente amendoados",
    brows: "Castanho-escuras, cheias, arco suave",
    nose: "Reto e proporcional",
    lips: "Rosa natural, volume médio, inferior discretamente mais cheio",
  },
  skin: {
    tone: "Clara a clara-média",
    undertone: "Quente-neutro",
    freckles: "Naturais no nariz e bochechas centrais",
    texture: "Natural e realista",
  },
  hair: {
    base: "Castanho",
    roots: "Mais escuras",
    highlights: "Caramelo natural",
    hairstyleRule: "A identidade de cor é fixa; o penteado pode seguir a cena quando autorizado",
  },
  body: {
    build: "Slim feminino com definição natural suave",
    definition: "Natural, baixa; não atlética",
    torso: "Comprimento natural, levemente alongado",
    waist: "Moderadamente estreita e definida",
  },
  proportions: {
    legs: "Proporcionais; nunca alongar",
    hips: "Naturais e proporcionais",
    thighs: "Sem aumento artificial",
    bust: "Sem aumento artificial",
  },
  fixed: {
    tattoos: "Nenhuma",
    jewelry: "Somente quando pedida",
    phone: "Prata com case trançada cobre-marrom quando usado como prop canônico",
    beautyFilter: "Não usar",
  },
};

export const DEFAULT_DNA_RULES = [
  "Não alongar pernas, encurtar torso, elevar cintura ou aumentar artificialmente quadris, coxas ou busto.",
  "Não redesenhar o rosto; preservar identidade, sardas, tom de pele e textura realista.",
  "Preservar cor, raiz e luzes do cabelo; o penteado pode seguir a cena quando autorizado.",
  "Não adicionar tatuagens, pulseiras, joias ou marcas não definidas.",
];

const TRAIT_KEYS: Record<DnaSectionKey, string[]> = {
  face: ["shape", "eyes", "brows", "nose", "lips"],
  skin: ["tone", "undertone", "freckles", "texture"],
  hair: ["base", "roots", "highlights", "hairstyleRule"],
  body: ["build", "definition", "torso", "waist"],
  proportions: ["legs", "hips", "thighs", "bust"],
  fixed: ["tattoos", "jewelry", "phone", "beautyFilter"],
};

export function normalizeDnaTraits(value: unknown): DnaTraits | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const result: Record<string, Record<string, string>> = {};

  for (const section of Object.keys(TRAIT_KEYS) as DnaSectionKey[]) {
    const rawSection = source[section];
    if (!rawSection || typeof rawSection !== "object") return null;
    const sectionSource = rawSection as Record<string, unknown>;
    result[section] = {};

    for (const key of TRAIT_KEYS[section]) {
      const raw = sectionSource[key];
      if (typeof raw !== "string") return null;
      const normalized = raw.trim().replace(/\s+/g, " ");
      if (!normalized || normalized.length > 240) return null;
      result[section][key] = normalized;
    }
  }

  return result as DnaTraits;
}

export function normalizeDnaRules(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const rules = value.map((rule) => typeof rule === "string" ? rule.trim().replace(/\s+/g, " ") : "");
  if (rules.some((rule) => !rule || rule.length > 360)) return null;
  return rules;
}

export function normalizeDnaAuthorityIds(value: unknown): DnaAuthorityIds | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<string, unknown>;
  const result = {} as DnaAuthorityIds;
  for (const key of ["face", "half_body", "full_body", "back"] as DnaAuthorityVariant[]) {
    const raw = source[key];
    if (raw === null) result[key] = null;
    else if (typeof raw === "string" && raw.trim() && raw.length <= 100) result[key] = raw.trim();
    else return null;
  }
  return result;
}
