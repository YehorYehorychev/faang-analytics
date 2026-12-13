import {
  BriefcaseMedical,
  Shield,
  ShieldCheck,
  Skull,
  ChevronRight,
  Crosshair,
} from "lucide-react";
import { useUI } from "../ui";
import { nameOf } from "./map";
import type { Marker, Position } from "./types";
import {
  effects,
  utilityOf,
  utilitySlots,
  itemName,
  iconType,
  type Utility,
} from "./loadout";

// Original monochrome HUD marks. A visible item name always accompanies the glyph.
const marks = {
  pistol: "M9 5h32v5h-4v2H24l-2 7h-8l2-9H9Z",
  ak: "M1 9h10l5-3h19v2h11v2H30l-2 2 4 5-4 2-5-7h-5l-2 6h-4l1-7-12 4Z",
  m4: "M1 7h11l2-2h9v2h13l2 1h9v2H28v6l-5 1-1-6h-5l-2 6h-4l1-7-11 3Z",
  scope:
    "M1 8h13l2-2h4V5h-4V2h14v3h-5v1h7v2h15v2H27v4h-6v-3h-5l-2 5h-4v-5l-9 4Z",
  primary: "M1 7h33l2 1h10v2H27l1 6-5 1-2-6h-5l-2 6h-4l1-7-10 4Z",
  compact: "M4 7h10l1-2h21v2h6v4h-9l2 6h-5l-2-6h-6l-2 6h-5v-7H4Z",
  knife: "M3 9h14V6h2v2h26Q39 15 19 12v2h-2v-2H3Z",
};
function GearIcon({ id }: { id: string }) {
  const variant = iconType(id);
  return variant ? (
    <svg aria-hidden="true" className="slotMark" viewBox="0 0 48 20">
      <path d={marks[variant]} fill="currentColor" />
    </svg>
  ) : null;
}
function Token({ id, active = false }: { id: Utility; active?: boolean }) {
  const { t } = useUI();
  const def = effects[id];
  return (
    <svg
      className={active ? "utilGlyph equipped" : "utilGlyph"}
      style={{ color: def.color }}
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
      fillRule="evenodd"
    >
      <title>{t(def.key)}</title>
      <g transform={id === "HE" ? undefined : "rotate(18 12 12)"}>
        <path d={def.shape} fill="#d7e0ed" />
        <path d={def.stripe} />
      </g>
    </svg>
  );
}
export function UtilityLegend() {
  const { t } = useUI();
  return (
    <span className="utilityLegend">
      {(Object.keys(effects) as Utility[]).map((id) => (
        <span key={id}>
          <Token id={id} />
          {t(effects[id].key)}
        </span>
      ))}
    </span>
  );
}
export function PlayerCard({
  p,
  i,
  name,
  self,
  selected,
  follow,
}: {
  p: Position | null;
  i: number;
  name: string;
  self: boolean;
  selected: boolean;
  follow: () => void;
}) {
  const { t } = useUI();
  const held = p?.held ?? "";
  const active = utilityOf(held);
  const gun = p?.carried ?? (active || held === "c4" ? "" : held);
  const slots = utilitySlots(p?.utility);
  const hand = active ? t(effects[active].key) : itemName(held);
  const label = [
    t(i < 5 ? "mine" : "enemy"),
    p?.place && nameOf(p.place),
    p ? p.hp + " HP" : "0 HP",
    gun && t("loadoutLabel") + " " + itemName(gun),
    held && t("heldLabel") + " " + hand,
    p?.armor ? t("armorValue") + " " + p.armor : "",
    p?.helmet ? t("helmetLabel") : "",
    p?.kit ? t("kitLabel") : "",
    p?.c4 ? "C4" : "",
    ...slots.map((k) => t(effects[k].key)),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <button
      className={p ? "" : "dead"}
      data-me={self || undefined}
      aria-description={label}
      aria-pressed={selected}
      onClick={follow}
    >
      <b>{i + 1}</b>
      <span className="playerTag" title={name}>
        {self && <span className="selfTag">{t("yourself")} </span>}
        <span>{name}</span>
      </span>
      <strong className={p && p.hp < 26 ? "critical" : ""}>
        {p?.c4 && <span className="carryC4">C4</span>}
        {p?.kit && (
          <span className="carryKit">
            <BriefcaseMedical size={14} aria-hidden="true" />
            KIT
          </span>
        )}
        {!!p?.armor &&
          (p.helmet ? (
            <ShieldCheck size={14} aria-hidden="true" />
          ) : (
            <Shield size={13} aria-hidden="true" />
          ))}
        {p ? p.hp : <Skull size={14} aria-hidden="true" />}
      </strong>
      {p && (
        <small>
          <span className={"playerItem" + (held === gun ? " inHand" : "")}>
            <GearIcon id={gun} />
            {itemName(gun)}
          </span>
          <span className="playerUtil">
            {held && held !== gun && held !== "c4" && !active && (
              <span className="otherHeld">
                {iconType(held) === "knife" ? (
                  <GearIcon id={held} />
                ) : (
                  itemName(held)
                )}
              </span>
            )}
            {slots.map((id, j) => (
              <Token
                key={j}
                id={id}
                active={id === active && slots.indexOf(id) === j}
              />
            ))}
          </span>
          <span className="money">{p.cash != null ? "$" + p.cash : ""}</span>
        </small>
      )}
      <i>
        <i style={{ width: (p?.hp ?? 0) + "%" }} />
      </i>
    </button>
  );
}
export function Kill({
  event: e,
  names,
  me,
  current,
  seen,
  stamp,
  go,
}: {
  event: Marker;
  names: string[];
  me: number;
  current: boolean;
  seen: boolean;
  stamp: string;
  go: () => void;
}) {
  const { t } = useUI();
  const by = names[e.by] ?? "—",
    target = names[e.target] ?? "—";
  const id = e.item ?? "",
    util = utilityOf(id);
  const name = itemName(id);
  const role = e.target === me ? "death" : e.by === me ? "kill" : "";
  const badge =
    role === "death" ? t("selfDeath") : role === "kill" ? t("selfKill") : "";
  const team = (i: number) => (i < 0 ? "" : t(i < 5 ? "mine" : "enemy"));
  const label = [
    stamp,
    by,
    "→",
    target,
    name,
    e.head ? "HS" : "",
    badge,
    current ? t("latestKill") : !seen ? t("upcomingKill") : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      aria-current={current ? "time" : undefined}
      title={label}
      aria-description={[
        by,
        team(e.by),
        "→",
        target,
        team(e.target),
        current ? t("latestKill") : !seen ? t("upcomingKill") : "",
      ]
        .filter(Boolean)
        .join(" ")}
      className={
        (current ? "live" : seen ? "seen" : "pendingKill") +
        " squad" +
        Number(e.by >= 5)
      }
      data-self={role || undefined}
      onClick={go}
    >
      <time data-multi={stamp.startsWith("R") || undefined}>
        {current && <span aria-hidden="true" className="nowIndicator" />}
        {stamp}
      </time>
      <span className="fragBy">
        {e.by >= 0 && (
          <i
            aria-hidden="true"
            className={"teamShape squad" + Number(e.by >= 5)}
          />
        )}
        <span>{by}</span>
      </span>
      <ChevronRight size={14} aria-hidden="true" />
      <span className="fragTarget">
        <span>{target}</span>
        {e.target >= 0 && (
          <i
            aria-hidden="true"
            className={"teamShape squad" + Number(e.target >= 5)}
          />
        )}
      </span>
      <small>
        {badge && <span className="fragBadge">{badge}</span>}
        {util ? <Token id={util} /> : <GearIcon id={id} />}
        <span className="fragItem">{name}</span>
        {e.head && (
          <b className="headshot">
            <Crosshair size={11} aria-hidden="true" />
            HS
          </b>
        )}
      </small>
    </button>
  );
}
