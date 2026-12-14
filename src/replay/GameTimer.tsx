import planted from "../icons/cs2/teamcounter_bomb-planted.svg";
import defused from "../icons/cs2/teamcounter_bomb-planted-defused.svg";
import { useUI } from "../ui";
import type { RoundClock } from "./clock";
export function GameTimer({ clock }: { clock: RoundClock }) {
  const { t } = useUI();
  return (
    <span
      className="gameClock"
      role="timer"
      title={t(clock.mode)}
      aria-label={t(clock.mode) + " " + clock.display}
      data-phase={clock.outcome ?? clock.mode}
      data-urgent={
        (clock.mode === "roundClock" &&
          /^0:(0[0-9]|10)$/.test(clock.display)) ||
        undefined
      }
    >
      {clock.mode === "plantClock" && clock.display !== "C4" && (
        <small>
          <img
            alt=""
            width="18"
            height="18"
            src={clock.outcome === "defused" ? defused : planted}
          />
          C4
        </small>
      )}
      {clock.display}
    </span>
  );
}
export function AttemptBar({
  clock,
  names,
}: {
  clock: RoundClock;
  names: string[];
}) {
  const { t } = useUI();
  const { attempt: a, outcome } = clock;
  if (!a && !outcome) return null;
  const margin = a?.margin;
  const action = clock.placing ? "placing" : "defusing";
  const status = outcome ?? (a?.interrupted ? "interrupted" : action);
  const unit = t("secondsUnit");
  return (
    <div className="attempt" data-result={status}>
      <b role="status">{t(status)}</b>
      {a && (
        <>
          <span title={names[a.player]}>{names[a.player]}</span>
          {!outcome && !a.interrupted && a.left != null && (
            <strong>
              {a.left}
              {unit}
            </strong>
          )}
          {margin != null && !a.interrupted && (
            <b className={margin < 0 ? "tooLate" : "timely"}>
              {Math.abs(margin) < 0.02
                ? t("closeTime")
                : t(margin >= 0 ? "marginTime" : "missingTime") +
                  " " +
                  Math.abs(margin).toFixed(2) +
                  unit}
            </b>
          )}
          {a.progress != null && !outcome && !a.interrupted && (
            <progress aria-label={t(action)} max={1} value={a.progress} />
          )}
        </>
      )}
    </div>
  );
}
