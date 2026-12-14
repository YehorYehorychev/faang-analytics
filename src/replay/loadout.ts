// Match demo item IDs only. Do not guess the contents of unknown slots.
export const effects = {
  SM: {
    color: "#93deff",
    key: "smokeLabel",
    shape: "M8 1h8l4 4v6h-2V6l-3-2v2H9V4H7z M6 7h11l1 2v12l-2 2H7l-2-2V9z",
    stripe: "M5 10h13v4H5z M6 19h11v2H6z",
  },
  FB: {
    color: "#ffe985",
    key: "flashLabel",
    shape:
      "M9 1h6l4 3v6h-2V5l-2-1v2H9z M5 7h12v3h-2v9h2v4H5v-4h2v-9H5z M10 11h2v3h-2z M10 15h2v3h-2z",
    stripe: "M5 7h12v3H5z M5 19h12v3H5z",
  },
  HE: {
    color: "#ff7885",
    key: "heLabel",
    shape: "M8 2h7l6 6v4l-7-6v2c5 1 7 4 7 8a9 8 0 1 1-18 0c0-4 2-7 7-8V6H7z",
    stripe: "M4 11h16l1 4H3z",
  },
  MO: {
    color: "#ff9d51",
    key: "mollyLabel",
    shape:
      "M8 1h6v3h-1v5l4 4v9l-2 1H6l-1-1v-9l4-4V4H8z M14 3q5-5 7 0l2 3-5-1-2 2z",
    stripe: "M5 14h12v5H5z",
  },
  IN: {
    color: "#ff9d51",
    key: "incLabel",
    shape: "M8 2h7l5 4v6h-2V7l-4-2v2H8z M7 8h10l2 3v10l-2 2H7l-2-2V11z",
    stripe: "M5 11h14v8H5z M10 12h4v5h-4z",
  },
  DC: {
    color: "#d8abff",
    key: "decoyLabel",
    shape: "M9 2h7l4 4v4h-2V7l-4-3v2H9z M5 7h12v3h-2v9h2v3H5v-3h2v-9H5z",
    stripe: "M6 11h10v3H6z M6 15h10v3H6z",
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
export const itemName = (raw: string) => {
  const name = raw.toLowerCase().replace(/^weapon_/, "");
  if (name.startsWith("knife") || name === "bayonet") return "Knife";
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
    deagle: "Deagle",
    elite: "Dualies",
    cz75a: "CZ75",
    tec9: "Tec-9",
    revolver: "R8",
    taser: "Zeus",
    mp5sd: "MP5-SD",
    mac10: "MAC-10",
    ump45: "UMP-45",
    xm1014: "XM1014",
    bizon: "Bizon",
    mag7: "MAG-7",
    sawedoff: "Sawed-Off",
    scar20: "SCAR-20",
  };
  return Object.hasOwn(labels, name)
    ? labels[name]
    : name.replaceAll("_", " ").toUpperCase();
};
