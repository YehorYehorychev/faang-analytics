// Match demo item IDs only. Do not guess the contents of unknown slots.
export const effects = {
  SM: {
    color: "#93deff",
    key: "smokeLabel",
    icon: "smokegrenade",
  },
  FB: {
    color: "#ffe985",
    key: "flashLabel",
    icon: "flashbang",
  },
  HE: {
    color: "#ff7885",
    key: "heLabel",
    icon: "hegrenade",
  },
  MO: {
    color: "#ff9d51",
    key: "mollyLabel",
    icon: "molotov",
  },
  IN: {
    color: "#ff9d51",
    key: "incLabel",
    icon: "incgrenade",
  },
  DC: {
    color: "#d8abff",
    key: "decoyLabel",
    icon: "decoy",
  },
} as const;
export type Utility = keyof typeof effects;
export const utilities = new Map<string, Utility>(
  (Object.keys(effects) as Utility[]).map((key) => [effects[key].icon, key]),
);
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
