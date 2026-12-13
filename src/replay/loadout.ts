// Match demo item IDs only. Do not guess the contents of unknown slots.
export const effects = {
  SM: {
    color: "#93deff",
    key: "smokeLabel",
    shape: "M9 2h6l4 3v5h-2V6l-2-1v2H9zM6 8h11v3H6zm0 5h11v7l-1 2H7l-1-2z",
    stripe: "M6 11h11v2H6z",
  },
  FB: {
    color: "#ffe985",
    key: "flashLabel",
    shape:
      "M9 2h6l4 3v5h-2V6l-2-1v2H9zM6 7h11v3H6zm2 3h7v9H8zm-2 9h11v3H6zM10 11h3v2h-3zm0 4h3v2h-3z",
    stripe: "M6 19h11v3H6z",
  },
  HE: {
    color: "#ff7885",
    key: "heLabel",
    shape: "M9 3h7l4 4v4l-5-5v2H9zM4 12q1-4 8-4t8 4zm0 2h16a8 8 0 0 1-16 0",
    stripe: "M4 12h16v2H4z",
  },
  MO: {
    color: "#ff9d51",
    key: "mollyLabel",
    shape: "M10 2h5v3h-1v4l3 3v9l-1 1H7l-1-1v-9l4-3zm5 1 5-2-1 3 2 3z",
    stripe: "M6 14h11v4H6z",
  },
  IN: {
    color: "#ff9d51",
    key: "incLabel",
    shape: "M8 2h7l4 4v4l-4-5v2H8zM6 8h11l1 3v9l-2 2H7l-2-2v-9z",
    stripe: "M5 11h13v8H5z",
  },
  DC: {
    color: "#d8abff",
    key: "decoyLabel",
    shape:
      "M9 2h6l4 3v5h-2V6l-2-1v2H9zM6 7h11v3H6zm2 4h7v3H8zm0 4h7v3H8zm-2 4h11v3H6z",
    stripe: "M6 7h11v3H6zm0 12h11v3H6z",
  },
} as const;
export type Utility = keyof typeof effects;
export const utilities = new Map<string, Utility>([
  ["smokegrenade", "SM"],
  ["flashbang", "FB"],
  ["hegrenade", "HE"],
  ["molotov", "MO"],
  ["incgrenade", "IN"],
  ["decoy", "DC"],
]);
export function utilityOf(id?: string) {
  return utilities.get((id ?? "").toLowerCase().replace(/^weapon_/, ""));
}
export function utilitySlots(list = "") {
  return list.split(" ").flatMap((token) => {
    const [key, n] = token.split("×");
    return Object.hasOwn(effects, key)
      ? Array<Utility>(Math.max(1, Math.min(4, Number(n) || 1))).fill(
          key as Utility,
        )
      : [];
  });
}
const sidearms = new Set(
  "glock usp_silencer hkp2000 deagle fiveseven p250 elite tec9 cz75a revolver".split(
    " ",
  ),
);
const primaries = new Set(
  "ak47 m4a1 m4a1_silencer aug sg556 galilar famas awp ssg08 g3sg1 scar20 mp5sd mp7 mp9 mac10 ump45 p90 bizon nova xm1014 sawedoff mag7 negev m249".split(
    " ",
  ),
);
export function carried(items: readonly { name: string }[]) {
  return (
    items.find((i) => primaries.has(i.name))?.name ??
    items.find((i) => sidearms.has(i.name))?.name
  );
}
export function iconType(item: string) {
  if (sidearms.has(item)) return "pistol";
  if (item === "ak47") return "ak";
  if (item === "m4a1" || item === "m4a1_silencer") return "m4";
  if (/^(awp|ssg08|g3sg1|scar20)$/.test(item)) return "scope";
  if (/^(mp[579]|mac10|ump45|p90|bizon)/.test(item)) return "compact";
  if (primaries.has(item)) return "primary";
  if (item.includes("knife") || item.includes("bayonet")) return "knife";
  return null;
}
export const itemName = (name: string) => {
  const labels: Record<string, string> = {
    ak47: "AK-47",
    m4a1: "M4A4",
    m4a1_silencer: "M4A1-S",
    usp_silencer: "USP-S",
    hkp2000: "P2000",
    galilar: "Galil",
    sg556: "SG 553",
    ssg08: "SSG 08",
    glock: "Glock",
    fiveseven: "Five-SeveN",
    hegrenade: "HE",
    inferno: "Fire",
    knife_t: "Knife",
  };
  return Object.hasOwn(labels, name)
    ? labels[name]
    : name.replaceAll("_", " ").toUpperCase();
};
