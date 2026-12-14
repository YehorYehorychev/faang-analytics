import { expect, it } from "vitest";
import {
  assess,
  band,
  fields,
  guide,
  bands,
  lobbyContext,
  recentForm,
} from "../../src/form";
import type { Match, Member } from "../../src/model";
const rows: Match[] = Array.from({ length: 20 }, (_, i) => ({
  id: String(i),
  win: i % 2 === 0,
  time: i + 1,
  map: "A",
  series: false,
  score: null,
  kills: i >= 10 ? 20 : 10,
  assists: 3,
  deaths: 10,
  rounds: 20,
  adr: i >= 10 ? 100 : 70,
  hs: 30,
}));
it("keeps each boundary inclusive and leaves missing data ungraded", () => {
  for (const key of fields) {
    expect(band(key, null)).toBeNull();
    expect(band(key, NaN)).toBeNull();
    guide[key].forEach((n, i) => {
      expect(band(key, n)).toBe(bands[i + 1]);
      expect(band(key, n - 0.001)).toBe(bands[i]);
    });
  }
});
it("grades completed results, accounts for rounds and suppresses biased samples", () => {
  expect(assess(rows, false).grade("kd")).toBe("excellent");
  expect(assess(rows, true).grade("kd")).toBeNull();
  expect(assess(rows.slice(0, 4), false).grade("adr")).toBeNull();
  expect(
    assess(
      rows.map((x) => ({ ...x, deaths: 0 })),
      false,
    ).grade("kd"),
  ).toBeNull();
  expect(
    assess(
      rows.map((x) => ({ ...x, rounds: 40 })),
      false,
    ).grade("avg"),
  ).toBe("below");
  expect(
    assess(
      rows.map((x) => ({ ...x, adr: null })),
      false,
    ).grade("adr"),
  ).toBeNull();
});
it("compares non-overlapping groups of ten without filling gaps", () => {
  const s = recentForm([...rows].reverse());
  expect(s?.current.kd).toBe(2);
  expect(s?.prior.kd).toBe(1);
  expect(recentForm(rows.slice(1))).toBeNull();
  expect(recentForm([rows[0], ...rows.slice(0, 19)])).toBeNull();
  expect(
    recentForm([...rows.slice(0, 19), { ...rows[19], kills: null }])?.current
      .kd,
  ).toBeNull();
});
it("uses the median of the other nine without inventing a missing stat", () => {
  const members = rows.slice(0, 10).map(
    (m, i) =>
      ({
        ...m,
        name: m.id,
        adr: 10 * i,
        utility: null,
        flashes: null,
        flashed: null,
        entries: null,
        attempts: null,
        clutches: null,
      }) satisfies Member,
  );
  expect(
    lobbyContext(members[0], members).find((s) => s.label === "ADR")?.median,
  ).toBe(50);
  expect(lobbyContext(members[0], members.slice(1))).toEqual([]);
  expect(
    lobbyContext(
      members[0],
      members.map((m) => ({ ...m, adr: null })),
    ).map((s) => s.label),
  ).toEqual(["K/D", "KDA"]);
});
