// Match demo item IDs only. Do not guess the contents of unknown slots.
export const effects = {
  SM: {
    color: "#93deff",
    label: "SMOKE",
    key: "smokeLabel",
    shape: "M5 17a4 4 0 1 1 1-8 6 6 0 0 1 11.5 0A4 4 0 1 1 18 17ZM5 21h12",
  },
  FB: {
    color: "#ffe985",
    label: "FLASH",
    key: "flashLabel",
    shape:
      "M12 2l2 7 8 3-8 2-2 8-2-8-8-2 8-3zM4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1",
  },
  HE: {
    color: "#ff7885",
    label: "HE",
    key: "heLabel",
    shape: "M12 3l9 6-3.5 11h-11L3 9zM12 8v5m0 3v.1",
  },
  MO: {
    color: "#ff9d51",
    label: "MOLLY",
    key: "mollyLabel",
    shape:
      "M12 2C13 8 4 9 5 15a7 7 0 0 0 14-1c0-2-1-4-2-5l-2 3c1-5-1-9-3-10zM12 14l-2 4a2 2 0 0 0 4 0z",
  },
  IN: {
    color: "#ff9d51",
    label: "INC",
    key: "incLabel",
    shape:
      "M12 2C13 8 4 9 5 15a7 7 0 0 0 14-1c0-2-1-4-2-5l-2 3c1-5-1-9-3-10zM9 15h6m-5 3h4",
  },
  DC: {
    color: "#d8abff",
    label: "DECOY",
    key: "decoyLabel",
    shape:
      "M12 10a2 2 0 1 0 0 4 2 2 0 1 0 0-4M7 6a8 8 0 0 0 0 12m10 0a8 8 0 0 0 0-12M4 3a12 12 0 0 0 0 18M20 3a12 12 0 0 1 0 18",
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
