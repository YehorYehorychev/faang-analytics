// Local Panorama SVGs only. Derive the allowlist from files present at
// build time, so an unknown demo string can never become a request URL.
const assets = import.meta.glob<string>("../icons/cs2/equipment/*.svg", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
});
export const silhouettes = new Map(
  Object.entries(assets).map(([file, url]) => [
    file.slice(file.lastIndexOf("/") + 1, -4),
    url,
  ]),
);
export function iconType(item: string) {
  const name = item.toLowerCase().replace(/^weapon_/, "");
  const id = name === "kit" ? "defuser" : name === "vest" ? "kevlar" : name;
  return silhouettes.has(id) ? id : null;
}
