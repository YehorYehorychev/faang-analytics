import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { useUI } from "../ui";
import type { Economy, Buy } from "./types";

const money = (n: number | null | undefined) =>
  n != null && Number.isFinite(n) ? "$" + n.toLocaleString("en-US") : "—";
import { itemName, effects, utilitySlots } from "./loadout";
import { GearIcon, Token, UtilityLegend } from "./Hud";
export function EconomySheet({
  names,
  me,
  side,
  buy,
  round,
  close,
}: {
  names: string[];
  me: number;
  side: number;
  buy: Economy;
  round: number;
  close: () => void;
}) {
  const { t } = useUI();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className="economySheet"
      ref={ref}
      aria-label={t("buy")}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div>
        <header>
          <h3>
            {t("buy")} · {t("oneRound")} {round}
          </h3>
          <button className="icon" aria-label={t("close")} onClick={close}>
            <X size={18} />
          </button>
        </header>
        <p>
          {t("afterFreeze")} · {t("buyHelp")}
        </p>
        <div className="ecoTeams">
          {[0, 1].map((team) => {
            const actual = team ? 5 - side : side;
            const lineup = buy.players.slice(team * 5, team * 5 + 5);
            const sum = (
              key: keyof Pick<Buy, "equipment" | "cash" | "spent">,
            ) => money(lineup.reduce((n, p) => n + (p?.[key] ?? NaN), 0));
            const loss = buy.losses[actual - 2];
            return (
              <section key={team} className={"squad" + team}>
                <h4>
                  <span>
                    <i className="teamShape" aria-hidden="true" />{" "}
                    {t(team ? "enemy" : "mine")} · {actual === 2 ? "T" : "CT"}
                  </span>
                  {loss != null && (
                    <small>
                      {t("lostBonus")} {money(loss)}
                    </small>
                  )}
                </h4>
                <div className="ecoLine ecoKeys">
                  <span>{t("player")}</span>
                  <span>{t("spentMoney")}</span>
                  <span>{t("cashLeft")}</span>
                  <span>{t("gear")}</span>
                </div>
                {lineup.map((p, j) => (
                  <div key={j} className="ecoLine">
                    <b>
                      {team * 5 + j === me && (
                        <span className="selfTag">{t("yourself")}</span>
                      )}{" "}
                      {names[team * 5 + j]}
                    </b>
                    <span>{money(p?.spent)}</span>
                    <span>{money(p?.cash)}</span>
                    <span>{money(p?.equipment)}</span>
                    {p && (
                      <small className="ecoGear">
                        {p.items.map((item, k) => (
                          <span key={k}>
                            <GearIcon id={item} />
                            {itemName(item)}
                          </span>
                        ))}
                        <span>
                          <GearIcon id="vest" />
                          {t("armorValue")} {p.armor}
                        </span>
                        {p.helmet && (
                          <span>
                            <GearIcon id="helmet" />
                            {t("helmetLabel")}
                          </span>
                        )}
                        {p.kit && (
                          <span>
                            <GearIcon id="kit" title={t("kitLabel")} />
                            {t("kitLabel")}
                          </span>
                        )}
                        <span>
                          {utilitySlots(p.utility).map((id, k) => (
                            <span
                              key={k}
                              role="img"
                              aria-label={t(effects[id].key)}
                            >
                              <Token id={id} />
                            </span>
                          ))}
                        </span>
                      </small>
                    )}
                  </div>
                ))}
                <div className="ecoLine ecoTotals">
                  <span>Σ</span>
                  <span>{sum("spent")}</span>
                  <span>{sum("cash")}</span>
                  <span>{sum("equipment")}</span>
                </div>
              </section>
            );
          })}
        </div>
        <UtilityLegend />
      </div>
    </dialog>
  );
}
