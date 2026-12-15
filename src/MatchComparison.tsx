import { useState } from "react";
import { Dropdown, useUI } from "./ui";
import type { Board } from "./model";
import { matchLine } from "./compare";
import { ComparisonRow, EdgeLegend } from "./Comparison";
import { StatHint } from "./StatHint";

type Line = ReturnType<typeof matchLine>;

export function MatchComparison({
  teams,
  id,
  detail,
  names,
}: {
  teams: Board["teams"];
  id: string;
  detail: boolean;
  names: string[];
}) {
  const { t } = useUI();
  const [individual, toggle] = useState(false);
  const [picks, pick] = useState<string[]>([]);
  if (teams.length !== 2 || teams.some((s) => !s.players.length)) return null;
  const selected = teams.map(
    ({ players }, i) =>
      players.find((p) => p.id === picks[i]) ??
      players.find((p) => p.id === id) ??
      players.reduce((a, b) => ((a.adr ?? -1) >= (b.adr ?? -1) ? a : b)),
  );
  const stats = teams.map((team, i) =>
    matchLine(individual ? [selected[i]] : team.players, individual),
  );
  const metric = (
    key: keyof Omit<Line, "openings" | "solo" | "oneTwo">,
    label: string,
    precision: 0 | 1 | 2 = 0,
  ) => (
    <ComparisonRow
      label={label}
      values={stats.map((s) => s[key])}
      precision={precision}
      direction={key === "flashes" ? "neutral" : "higher"}
    />
  );
  const duels = (key: "openings" | "solo" | "oneTwo", label: string) => {
    const results = stats.map((s) => s[key]);
    return (
      <ComparisonRow
        label={label}
        precision="%"
        values={results.map((d) => d.rate)}
        notes={results.map((d) => d.count)}
      />
    );
  };
  return (
    <section className="matchComparison" aria-label={t("edgeVersus")}>
      <div className="edgeToolbar">
        <div className="segmented" role="group" aria-label={t("edgeVersus")}>
          <button aria-pressed={!individual} onClick={() => toggle(false)}>
            {t("edgeTeams")}
          </button>
          <button aria-pressed={individual} onClick={() => toggle(true)}>
            {t("edgePlayers")}
          </button>
        </div>
        <EdgeLegend />
      </div>
      <div className="edgeNames">
        {teams.map((team, i) => (
          <div key={i}>
            <strong>{names[i]}</strong>
            {individual && (
              <Dropdown
                aria-label={names[i]}
                value={selected[i].id}
                onChange={(e) => {
                  const next = selected.map((p) => p.id);
                  next[i] = e.target.value;
                  pick(next);
                }}
              >
                {team.players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {p.id === id ? " · " + t("yourself") : ""}
                  </option>
                ))}
              </Dropdown>
            )}
          </div>
        ))}
        <StatHint
          text={
            <>
              {t(individual ? "edgeIndividual" : "edgeScope")} {t("edgeGuide")}
            </>
          }
        >
          {t("edgeVersus")}
        </StatHint>
      </div>
      {detail ? (
        <>
          {duels("openings", t("openingShort"))}
          {duels("solo", "1v1")}
          {duels("oneTwo", "1v2")}
          {metric("flashes", t("flashes"))}
          {metric("blinds", t("flashed"))}
          {metric("perFlash", t("perFlash"), 2)}
          {metric("damage", t("utility"))}
        </>
      ) : (
        <>
          {metric("adr", "ADR", 1)}
          {metric("kd", "K/D", 2)}
          {metric("kda", "KDA", 2)}
          {metric("assists", t("edgeAssists"))}
          {stats.some((s) => s.rating != null) &&
            metric("rating", "FACEIT Rating", 2)}
        </>
      )}
    </section>
  );
}
