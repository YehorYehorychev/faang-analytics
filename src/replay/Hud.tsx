import { Skull, ChevronRight, Crosshair } from "lucide-react";
import { useUI } from "../ui";
import { nameOf } from "./map";
import type { Marker, Position } from "./types";
import {
  effects,
  utilityOf,
  utilitySlots,
  itemName,
  type Utility,
} from "./loadout";

import { iconType, silhouettes } from "./gear";
export function GearIcon({ id, title }: { id: string; title?: string }) {
  const variant = iconType(id);
  if (!variant) return null;
  const [width, d] = silhouettes[variant];
  return (
    <svg
      aria-hidden="true"
      data-gear={variant}
      className={width === 36 ? "gearBadge" : "slotMark"}
      viewBox={`0 0 ${width} 36`}
      width={width}
      height="36"
    >
      <title>{title ?? itemName(id)}</title>
      <path d={d} fill="currentColor" fillRule="evenodd" />
    </svg>
  );
}
export function Token({
  id,
  active = false,
}: {
  id: Utility;
  active?: boolean;
}) {
  const { t } = useUI();
  const def = effects[id];
  return (
    <svg
      className={active ? "utilGlyph equipped" : "utilGlyph"}
      data-utility={id}
      style={{ color: def.color }}
      viewBox={
        id === "HE" ? "0 0 24 24" : id === "MO" ? "-2 -2 28 28" : "-1 -1 26 26"
      }
      aria-hidden="true"
      fill="currentColor"
      fillRule="evenodd"
    >
      <title>{t(def.key)}</title>
      <g transform={id === "HE" ? undefined : "rotate(14 12 12)"}>
        <path d={def.shape} fill="#e2ebf8" />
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
  const other = held && held !== gun && held !== "c4" && !active ? held : "";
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
    p?.zeus && held !== "taser" ? "Zeus" : "",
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
        {p?.c4 && (
          <span className="carryC4">
            <GearIcon id="c4" />
            C4
          </span>
        )}
        {p?.kit && (
          <span className="carryKit">
            <GearIcon id="kit" title={t("kitLabel")} />
            KIT
          </span>
        )}
        {!!p?.armor && (
          <GearIcon id="vest" title={t("armorValue") + " " + p.armor} />
        )}
        {p?.helmet && <GearIcon id="helmet" title={t("helmetLabel")} />}
        {p ? p.hp : <Skull size={14} aria-hidden="true" />}
      </strong>
      {p && (
        <small>
          <span className={"playerItem" + (held === gun ? " inHand" : "")}>
            <GearIcon id={gun} />
            <span>{itemName(gun)}</span>
          </span>
          <span className="playerUtil">
            {p.zeus && held !== "taser" && (
              <span className="otherHeld">
                <GearIcon id="taser" />
              </span>
            )}
            {other && (
              <span className="otherHeld inHand">
                {iconType(other) ? <GearIcon id={other} /> : itemName(other)}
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
