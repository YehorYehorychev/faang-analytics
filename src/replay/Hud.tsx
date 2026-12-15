import { squadStyle } from "./sides";
import headshot from "../icons/cs2/icon_headshot.svg";
import { Skull, ChevronRight } from "lucide-react";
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
export function SideEmblem({ side }: { side: number }) {
  return (
    <i
      className="sideEmblem"
      aria-hidden="true"
      data-side={side === 3 ? "ct" : "t"}
    />
  );
}

const badges = new Set(["c4", "defuser", "kevlar", "helmet"]);
export function GearIcon({ id, title }: { id: string; title?: string }) {
  const variant = iconType(id);
  if (!variant) return null;
  return (
    <img
      alt=""
      data-gear={variant}
      className={badges.has(variant) ? "gearBadge" : "slotMark"}
      src={silhouettes.get(variant)}
      title={title ?? itemName(id)}
    />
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
  // Retain the exact alpha mask. Color is a secondary cue shared with the map.
  return (
    <i
      className={active ? "utilGlyph equipped" : "utilGlyph"}
      data-utility={id}
      style={{ color: def.color }}
      aria-hidden="true"
      title={t(def.key)}
    >
      <span style={{ maskImage: 'url("' + silhouettes.get(def.icon) + '")' }} />
    </i>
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
  side,
  names,
  me,
  current,
  seen,
  stamp,
  go,
}: {
  event: Marker;
  side: number;
  names: string[];
  me: number;
  current: boolean;
  seen: boolean;
  stamp: string;
  go: () => void;
}) {
  const { t } = useUI();
  const by = names[e.by] ?? "N/A",
    target = names[e.target] ?? "N/A";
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
      style={squadStyle(side)}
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
            <img src={headshot} alt="" width="15" height="15" />
            HS
          </b>
        )}
      </small>
    </button>
  );
}
