import { test, expect, type Page } from "@playwright/test";
import { accessibility } from "./accessibility";
const widths = [
  320, 360, 390, 430, 550, 671, 720, 768, 800, 1024, 1280, 1440, 1920, 2560,
];
async function fit(page: Page, width: number) {
  await page.setViewportSize({ width, height: width === 1024 ? 600 : 860 });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
    "width " + width,
  ).toBeLessThanOrEqual(1);
}
test("three languages, responsive layout, keyboard and validation", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  for (const l of ["en", "ru", "uk"]) {
    await page.locator("nav select").selectOption(l);
    await expect(page.locator("html")).toHaveAttribute("lang", l);
    await expect(page.locator(".language")).toContainText(
      l === "uk" ? "UA" : l.toUpperCase(),
    );
    for (const w of widths) await fit(page, w);
    await page.locator(".card").last().click();
    await expect(page.locator("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toHaveCount(0);
  }
  await page.reload();
  await expect(page.locator(".intro")).toHaveCSS("opacity", "1");
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  if (browserName === "chromium") await accessibility(page);
  await page.locator("input").fill("https://example.org");
  await page.locator("input").press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
});
test("animated boot, pending transition, reduced motion and network failure", async ({
  page,
}) => {
  let unblock!: () => void;
  const hold = new Promise<void>((resolve) => {
    unblock = resolve;
  });
  await page.route("**/api/faceit", async (route) => {
    await hold;
    await route.fulfill({ status: 429, json: { error: "limit" } });
  });
  await page.goto("/");
  await page.locator("input").fill("Testing");
  await page.locator("input").press("Enter");
  const logo = page.locator(".flight img");
  const sweep = page.locator(".flight .brandMotion span");
  const light = () =>
    sweep.evaluate((el) => getComputedStyle(el, "::before").transform);
  await expect(logo).toBeVisible();
  await expect(logo).toHaveCSS("transform", "none");
  await expect(page.locator(".shimmer")).toHaveCount(0);
  const a = await light();
  await expect.poll(light).not.toBe(a);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      sweep.evaluate((el) => getComputedStyle(el, "::before").animationName),
    )
    .toBe("none");
  unblock();
  await expect(page.getByRole("alert")).toContainText("Too many");
  await expect(logo).toHaveCount(0);
});
test("private opt-in check against real FACEIT history", async ({
  page,
  browserName,
}) => {
  const name = process.env.FAANG_TEST_PROFILE;
  test.skip(
    !name,
    "Set FAANG_TEST_PROFILE locally. No key or profile is needed for offline tests.",
  );
  await page.goto("/");
  await page.locator("input").fill(name!);
  await page.locator("input").press("Enter");
  const games = page.locator(".game");
  await expect(games.first()).toBeVisible();
  if (browserName === "chromium") await accessibility(page);
  for (const w of widths) await fit(page, w);
  for (const l of ["ru", "uk", "en"]) {
    await page.locator("nav select").selectOption(l);
    await fit(page, 320);
    await page.locator(".segmented button").nth(1).click();
    expect(await page.locator(".game .lost").count()).toBe(0);
    await page.locator(".segmented button").last().click();
    expect(await page.locator(".game .won").count()).toBe(0);
    await page.locator(".segmented button").first().click();
  }
  await games.first().locator(".openMatch").click();
  await expect(page.locator("dialog .roster")).toHaveCount(2);
  await expect(page.locator("dialog .me")).toHaveCount(1);
  for (const w of [320, 390, 800, 1440]) await fit(page, w);
  await page.goBack();
  await expect(page.locator("dialog")).toHaveCount(0);
  await expect(games.first()).toBeVisible();
  await page.locator(".tabs button").nth(1).click();
  await expect(page.locator(".mapgrid article").first()).toBeVisible();
  await page.locator(".openMapReport").first().click();
  const report = page.locator(".mapReportBody");
  await expect(report).toBeVisible();
  await expect(report.locator(".roundReport")).toHaveCount(0);
  await expect(report.locator(".recentMap button").first()).toBeVisible();
  for (const w of [320, 820, 1440]) {
    await fit(page, w);
    expect(
      await report.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  if (browserName === "chromium") await accessibility(page);
  await page.keyboard.press("Escape");
  await expect(report).toHaveCount(0);
  await page.locator(".mapgrid article button").first().click();
  expect(
    new Set(
      await page
        .locator(".game .map")
        .evaluateAll((nodes) => nodes.map((n) => n.firstChild?.textContent)),
    ).size,
  ).toBe(1);
  await page.locator(".tabs button").last().click();
  const gamesToCompare = page.locator(".versus select");
  if (await gamesToCompare.count()) {
    const before = await gamesToCompare.first().inputValue();
    await page.locator(".swap").click();
    await expect(gamesToCompare.last()).toHaveValue(before);
    for (const w of widths) await fit(page, w);
    await page.locator(".compareArea > button.subBtn").click();
    await expect(
      page.locator(".statLine").filter({ hasText: "Flashes thrown" }),
    ).toHaveCount(1);
    await expect(
      page.locator(".statLine").filter({ hasText: "K−D" }),
    ).toHaveCount(0);
    await expect(
      page.locator(".statLine").filter({ hasText: "Team opening win rate" }),
    ).toHaveCount(1);
    await page.locator("nav select").selectOption("uk");
    await expect(gamesToCompare.last()).toHaveValue(before);
  }
  await page.locator(".tabs button").first().click();
  await page.locator(".toolbar select").selectOption("");
  if (await page.locator(".more").count()) {
    const n = await games.count();
    await page.locator(".more").click();
    await expect.poll(() => games.count()).toBeGreaterThan(n);
  }
  await page.goBack();
  await expect(page.locator("input")).toBeVisible();
});
test("stats and forecast navigation follows the current view and preserves the profile", async ({
  page,
}) => {
  let searches = 0;
  await page.route("**/api/faceit", (route) => {
    searches++;
    return route.fulfill({
      json: {
        player: {
          id: "p0",
          name: "Member0",
          level: 9,
          elo: 1850,
          region: "EU",
        },
        matches: [],
        partial: false,
        next: null,
      },
    });
  });
  await page.goto("/");
  const stats = page.locator(".statsNav");
  const forecast = page.locator(".forecastNav");
  const current = page.locator('nav [aria-current="page"]');
  await expect(current).toHaveCount(0);
  await stats.click();
  const input = page.locator(".search input");
  await expect(input).toBeFocused();
  await input.fill("Member0");
  await input.press("Enter");
  await expect(current).toHaveText("Stats");
  const maps = page.locator(".tabs button").nth(1);
  await maps.click();
  for (const lang of ["uk", "ru", "en"]) {
    await page.locator("nav select").selectOption(lang);
    await expect(current).toHaveText(lang === "en" ? "Stats" : "Статистика");
    for (const width of [320, 390, 761, 1021, 1301, 1583]) {
      await fit(page, width);
      await expect(stats).toBeInViewport({ ratio: 1 });
      await expect(forecast).toBeInViewport({ ratio: 1 });
    }
  }
  await stats.click();
  await expect(maps).toHaveAttribute("aria-pressed", "true");
  await forecast.click();
  await expect(current).toHaveText("Match forecast");
  await page.locator("#roomLink").fill("unfinished");
  await forecast.click();
  await expect(page.locator("#roomLink")).toHaveValue("unfinished");
  await stats.click();
  await expect(page).toHaveURL(/#analysis$/);
  await expect(current).toHaveText("Stats");
  await expect(maps).toHaveAttribute("aria-pressed", "true");
  await page.goForward();
  await expect(current).toHaveText("Match forecast");
  await page.goBack();
  await expect(current).toHaveText("Stats");
  expect(searches).toBe(1);
});
test("home stays visible and each feature opens its own profile form", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".art.ready img")).toBeVisible();
  await page.locator(".brand").click();
  await expect(page.locator(".art.ready img")).toHaveCSS("opacity", "1");
  for (let i = 0; i < 3; i++) {
    await page.locator(".card").nth(i).click();
    const field = page.locator(".cardSearch input");
    await field.fill("");
    await page.locator(".cardSearch button").click();
    await expect(page.locator(".cardSearch [role=alert]")).toBeVisible();
    await page.keyboard.press("Escape");
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".motionSwitch")).toHaveCount(0);
  await expect(page.locator(".art.ready img")).toHaveCSS("opacity", "1");
});
test("all eight standalone community diagrams decode and have visible detail", async ({
  page,
}) => {
  await page.goto("/");
  const result = await page.evaluate(async () => {
    const images = [
      "ancient",
      "anubis",
      "cache",
      "cobblestone",
      "dust2",
      "inferno",
      "mirage",
      "nuke",
    ];
    return Promise.all(
      images.map(async (name) => {
        const img = new Image();
        img.src = "/maps/" + name + ".svg";
        await img.decode();
        const c = document.createElement("canvas");
        c.width = c.height = 512;
        const ctx = c.getContext("2d")!;
        ctx.drawImage(img, 0, 0, 512, 512);
        const pixels = ctx.getImageData(0, 0, 512, 512).data;
        let opaque = 0;
        for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 96) opaque++;
        return (
          img.naturalWidth === 1024 &&
          img.naturalHeight === 1024 &&
          opaque > 10000 &&
          opaque < 250000
        );
      }),
    );
  });
  expect(result).toEqual(Array(8).fill(true));
});

test("API scores fit the phone and follow the selected match", async ({
  page,
  browserName,
}) => {
  const roster = Array.from({ length: 10 }, (_, i) => ({
    id: "p" + i,
    name: "Member" + i,
    rating: [0.75, 1.9, 1.1, 1.4][i % 4],
    swing: i % 2 ? 12.77 : -12.77,
    kills: 11,
    deaths: 18,
    assists: 4,
    adr: 70,
    hs: 22,
    entries: 1,
    attempts: 2,
    utility: 5,
    flashed: 3,
    flashes: 2,
    won1v1: 1,
    played1v1: 2,
    won1v2: 0,
    played1v2: 0,
  }));
  roster[9].utility = 35;
  roster[9].adr = 99;
  const match = {
    ...roster[0],
    id: "test",
    map: "Arena",
    time: 100,
    win: false,
    score: [10, 13],
    series: false,
    rounds: 23,
  };
  const teams = [
    { score: 10, players: roster.slice(0, 5) },
    { score: 13, players: roster.slice(5) },
  ];
  let requests = 0;
  let showBoard!: () => void;
  const boardReady = new Promise<void>((resolve) => {
    showBoard = resolve;
  });
  await page.route("**/api/faceit", async (r) => {
    requests++;
    const body = r.request().postDataJSON();
    if (body.type === "board") await boardReady;
    await r.fulfill({
      json:
        body.type === "history"
          ? {
              player: {
                id: "p0",
                name: "Member0",
                elo: 1422,
                region: "EU",
                level: 7,
              },
              matches: [
                match,
                {
                  ...match,
                  id: "test2",
                  kills: 16,
                  deaths: 9,
                  assists: 4,
                  rating: null,
                  swing: null,
                  win: true,
                  score: [13, 10],
                },
              ],
              next: null,
              partial: false,
            }
          : {
              boards: [
                {
                  map: "Arena",
                  teams:
                    body.match === "test2"
                      ? teams.map((side, i) => ({
                          score: i ? 10 : 13,
                          players: side.players.map((p) =>
                            p.id === "p0"
                              ? {
                                  ...p,
                                  kills: 16,
                                  deaths: 9,
                                  assists: 4,
                                  rating: 1.4,
                                  swing: 0,
                                }
                              : p,
                          ),
                        }))
                      : teams,
                },
              ],
            },
    });
  });
  await page.goto("/");
  await page.locator("input").fill("Member0");
  await page.locator("input").press("Enter");
  await expect(page.locator(".profileRank .levelBadge")).toHaveAccessibleName(
    "Level 7",
  );
  for (const state of ["win", "loss"]) {
    const row = page.locator('.game[data-result="' + state + '"]').first();
    const fg = await row
      .locator(".outcome")
      .evaluate((el) => getComputedStyle(el).color);
    const tile = page
      .locator(state === "win" ? ".streak .won" : ".streak .lost")
      .first();
    await expect(tile).toHaveCSS("color", fg);
    await expect(tile).toHaveCSS(
      "background-color",
      await row
        .locator(".outcome")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
    );
    await expect(tile).toHaveCSS("box-shadow", "none");
    await expect(tile.locator("svg")).toBeVisible();
    await row.hover();
    expect(
      await row.evaluate((el) => getComputedStyle(el).boxShadow),
    ).toContain(fg);
    expect(
      await row
        .locator(".matchScore")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    ).toBeGreaterThanOrEqual(18);
  }
  const hint = page.locator(".game .kdaInfo").first();
  await hint.hover();
  await expect(page.getByRole("tooltip")).toContainText("11 − 18 = −7");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await hint.focus();
  await expect(page.getByRole("tooltip")).toContainText("Assists");
  await page.keyboard.press("Escape");
  await page.locator(".openMatch").first().click();
  await expect(page.locator("dialog .pendingRows .shimmer")).toHaveCount(3);
  await expect(page.locator(".loader")).toHaveCount(0);
  showBoard();
  await page.locator(".me .kdaInfo").click();
  await expect(page.locator(".pendingRows")).toHaveCount(0);
  await expect(page.getByRole("tooltip")).toContainText("Kills minus deaths");
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog")).toBeVisible();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await expect(page.locator(".gameTable .swing")).toHaveCount(10);
  await expect(page.locator(".gameTable .grade")).toHaveCount(10);
  for (const band of ["red", "white", "green", "gold"])
    await expect(
      page.locator(".gameTable .grade." + band).first(),
    ).toBeVisible();
  await expect(page.locator(".ratingSummary .grade")).toHaveText("0.75");
  await expect(page.locator(".game .boardLink")).toHaveAttribute(
    "href",
    /test2\/scoreboard$/,
  );
  await expect(page.locator(".me .grade")).toHaveText("0.75");
  await expect(page.locator(".me .swing")).toHaveText("−12.77%");
  await expect(page.locator(".game .swing").first()).toHaveText("−12.77%");
  await expect(page.locator(".game .swing").last()).toHaveText("N/A");
  expect(requests).toBe(2);
  for (const width of [320, 390, 670, 671, 768, 1280]) {
    await fit(page, width);
    const clipped = await page
      .locator(
        ".gameTable td,.gameTable thead th,.list .row .swing,.list .row .grade",
      )
      .evaluateAll((els) =>
        els
          .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 1)
          .map((e) => e.textContent),
      );
    expect(clipped, "score cells at " + width).toEqual([]);
  }
  if (browserName === "chromium") await accessibility(page);
  await page.locator(".statsTools .segmented button").nth(1).click();
  await expect(
    page.locator(".scoreScroll .demoSource, .scoreScroll .contributions"),
  ).toHaveCount(0);
  await expect(page.locator(".detailTable tfoot").first()).toContainText(
    "5 / 10",
  );
  const comparison = page.locator(".matchComparison");
  await expect(
    comparison.locator(".metricPair").last().locator("b"),
  ).toHaveText(["25", "55"]);
  await comparison.locator(".segmented button").last().click();
  await expect(
    comparison.locator(".metricPair").last().locator("b"),
  ).toHaveText(["5", "35"]);
  await expect(
    comparison.locator(".metricPair").last().locator("b").last(),
  ).toHaveAttribute("data-edge", "ahead");
  await comparison.locator("select").last().selectOption("p6");
  await expect(
    comparison.locator(".metricPair").last().locator("b[data-edge]"),
  ).toHaveCount(0);
  await comparison.locator(".segmented button").first().click();
  const team = page.locator(".detailTable tfoot").first();
  await expect(team.locator("td").nth(0)).toContainText("50%");
  await expect(team.locator("td").nth(2)).toHaveText("No attempts");
  await expect(team.locator("td").nth(3)).toHaveText("10");
  await expect(team.locator("td").nth(4)).toHaveText("15");
  await expect(team.locator("td").nth(5)).toHaveText("25");
  for (const lang of ["ru", "uk", "en"]) {
    await page.keyboard.press("Escape");
    await page.locator("nav select").selectOption(lang);
    await page.locator(".openMatch").first().click();
    await page.locator(".statsTools .segmented button").nth(1).click();
    for (const width of [320, 390, 670, 671, 800, 1440]) {
      await fit(page, width);
      const layout = await page.locator(".scoreScroll").evaluate((e) => {
        const dialog = e.closest("dialog")!;
        return {
          extra: dialog.scrollHeight - dialog.clientHeight,
          gap:
            e.getBoundingClientRect().right -
            e.querySelector("table")!.getBoundingClientRect().right,
          size: parseFloat(
            getComputedStyle(e.querySelector("tbody td")!).fontSize,
          ),
        };
      });
      const decoration = await page
        .locator('.statsTools button[aria-pressed="true"]')
        .evaluate((el) => getComputedStyle(el).boxShadow);
      expect(decoration).toBe("none");
      expect(layout.extra).toBeLessThanOrEqual(1);
      expect(layout.gap).toBeGreaterThanOrEqual(16);
      expect(layout.size).toBeGreaterThanOrEqual(width >= 1000 ? 16 : 14);
      const badCells = await page
        .locator(
          ".detailTable td, .detailTable tbody th, .detailTable tfoot th",
        )
        .evaluateAll((els) =>
          els
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.getAttribute("data-label") ?? el.tagName),
        );
      expect(badCells, "duels " + lang + " " + width).toEqual([]);
    }
  }
  if (browserName === "chromium") await accessibility(page);
  await expect(page.locator("a.scoreAction")).toHaveAttribute(
    "href",
    /test\/scoreboard$/,
  );
  await page.keyboard.press("Escape");
  const win = page.locator(".game").last();
  await win.locator(".kdaInfo").click();
  await expect(page.getByRole("tooltip")).toContainText("16 − 9 = +7");
  await page.keyboard.press("Escape");
  await win.locator(".openMatch").click();
  await expect(page.locator(".me .grade")).toHaveText("1.40");
  await page.keyboard.press("Escape");
  await expect(win.locator(".grade")).toHaveText("1.40");
  await expect(win.locator(".swing")).toHaveText("0.00%");
  await expect(page.locator(".ratingSummary small")).toContainText("2 / 2");
});

test("refresh and pagination leave the existing results in place with one busy control", async ({
  page,
}) => {
  let resume!: () => void;
  let hold: Promise<void> | undefined;
  await page.route("**/api/faceit", async (route) => {
    const { name, offset } = route.request().postDataJSON();
    await hold;
    await route.fulfill({
      json: {
        player: { id: name, name, level: 4, elo: null, region: "EU" },
        matches: [
          {
            id: offset ? "second" : "first",
            map: "Arena",
            time: offset ? 50 : 100,
            win: true,
            score: [13, 8],
            series: false,
            rounds: 21,
            kills: 18,
            deaths: 13,
            assists: 6,
            adr: 92,
            hs: 24,
          },
        ],
        partial: false,
        next: offset ? null : { offset: 30, before: 100 },
      },
    });
  });
  await page.goto("/");
  await page.locator("input").fill("Test");
  await page.locator("input").press("Enter");
  const more = page.locator(".more");
  const refresh = page.locator(".profile button.icon");
  await expect(more).toBeVisible();
  for (const button of [refresh, more]) {
    hold = new Promise<void>((resolve) => {
      resume = resolve;
    });
    await button.click();
    await expect(button).toBeDisabled();
    await expect(page.locator(".profile")).toBeVisible();
    await expect(page.locator(".loader,.shimmer")).toHaveCount(0);
    await expect(page.locator(".game")).toHaveCount(1);
    await expect(more).toHaveAttribute(
      "aria-busy",
      button === more ? "true" : "false",
    );
    resume();
    await expect(refresh).toBeEnabled();
  }
  await expect(more).toHaveCount(0);
  await expect(page.locator(".game")).toHaveCount(2);
});
test("profile highlights only top bands and respects reduced motion", async ({
  page,
  browserName,
}) => {
  const matches = Array.from({ length: 10 }, (_, i) => ({
    id: "match-" + i,
    time: 1700000000 - i * 3600,
    map: "Mirage",
    win: i < 6,
    score: i < 6 ? [13, 9] : [9, 13],
    series: false,
    rounds: 22,
    kills: 20,
    deaths: 15,
    assists: 7,
    adr: 101.1,
    hs: 40,
    rating: 1.94,
  }));
  await page.route("**/api/faceit", (route) =>
    route.fulfill({
      json: {
        player: {
          id: "p0",
          name: "Member0",
          level: 9,
          elo: 1876,
          region: "EU",
        },
        matches,
        partial: false,
        next: null,
      },
    }),
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  await page.locator(".search input").fill("Member0");
  await page.locator(".search input").press("Enter");
  const summary = page.locator(".summaryMetrics");
  const top = summary.locator('[data-band="excellent"]');
  await expect(top.locator("strong.goldInk")).toHaveText([
    "20.0",
    "1.80",
    "101.1",
  ]);
  await expect(summary.locator(".formFlame")).toHaveCount(3);
  await expect(summary.locator('[data-band="strong"] strong')).toHaveText([
    "60%",
    "1.33",
  ]);
  await expect(summary.locator(".ratingSummary .goldInk")).toHaveText("1.94");
  await expect(page.locator('.skillCrest[data-level="9"]')).toBeVisible();
  await expect(page.locator(".rankTrack > div")).toHaveAttribute(
    "style",
    /50%/,
  );
  const ink = top.locator(".goldInk").first();
  await expect(ink).toHaveCSS("animation-name", "statSilk");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(ink).toHaveCSS("animation-name", "none");
  await expect(top.locator(".formFlame").first()).toHaveCSS(
    "animation-name",
    "none",
  );
  await expect(page.locator(".rankTrack > div")).toHaveCSS(
    "animation-name",
    "none",
  );
  for (const width of [320, 375, 520, 921, 1440]) await fit(page, width);
  if (browserName === "chromium") await accessibility(page);
  await page.locator(".toolbar .segmented button").nth(1).click();
  await expect(summary.locator(".formMetric[data-band]")).toHaveCount(0);
  await expect(summary.locator(".formFlame")).toHaveCount(0);
  await expect(summary.locator(".formValue strong").first()).toHaveText("100%");
});

test("each profile renders its own CS2 skill badge on desktop and mobile", async ({
  page,
}) => {
  await page.route("**/api/faceit", (route) => {
    const { name } = route.request().postDataJSON();
    const level = Number(name.slice(4));
    return route.fulfill({
      json: {
        player: { id: name, name, level, elo: null, region: "EU" },
        matches: [],
        partial: false,
        next: null,
      },
    });
  });
  await page.goto("/");
  for (let i = 1; i <= 10; i++) {
    await page.locator("input").fill("Test" + i);
    await page.locator("input").press("Enter");
    const badge = page.locator(".profileRank .levelBadge");
    await expect(badge).toHaveAccessibleName("Level " + i);
    await expect(page.locator(".profileRank .rankTrack")).toHaveCount(0);
    await expect(badge).toHaveAttribute("src", "/icons/faceit/" + i + ".svg");
    for (const w of [320, 1280]) {
      await fit(page, w);
      await expect(badge).toBeVisible();
      expect(
        await badge.evaluate(async (el) => {
          const img = el as HTMLImageElement;
          await img.decode();
          return (
            img.naturalWidth > 0 && img.width === img.height && img.width >= 36
          );
        }),
      ).toBe(true);
    }
    await page.locator("button.brand").click();
    await expect(page.locator("input")).toBeVisible();
  }
});

test("hosted challenge retries the requested profile without saving its invitation", async ({
  page,
  browserName,
}) => {
  await page.route("**/api/faceit", async (route) => {
    const req = route.request();
    const name = req.postDataJSON().name;
    if (req.headers()["x-faang-invite"] !== "test-only")
      return route.fulfill({ status: 401, json: { error: "invite" } });
    await route.fulfill({
      json: {
        player: { id: name, name, level: 10, elo: 2300, region: "EU" },
        matches: [],
        partial: false,
        next: null,
      },
    });
  });
  await page.goto("/");
  await page.locator("input").fill("MemberA");
  await page.locator("input").press("Enter");
  const code = page.locator("input[name=invite]");
  await code.fill("wrong");
  await code.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await fit(page, 320);
  if (browserName === "chromium") await accessibility(page);
  await code.fill("test-only");
  await code.press("Enter");
  await expect(page.locator(".identity a")).toHaveText("MemberA");
  expect(
    await page.evaluate(() =>
      [
        JSON.stringify(localStorage),
        JSON.stringify(sessionStorage),
        location.href,
      ].join(" "),
    ),
  ).not.toContain("test-only");
});

test("narrow dialogs fit, keyboard returns to the trigger", async ({
  page,
}) => {
  await page.goto("/");
  await fit(page, 320);
  await page.setViewportSize({ width: 320, height: 1024 });
  for (const lang of ["ru", "uk", "en"]) {
    await page.locator("nav select").selectOption(lang);
    for (const trigger of ["footer button", ".strategyRow button"]) {
      const b = page.locator(trigger);
      await b.focus();
      await b.press("Enter");
      await expect(page.locator("dialog[open]")).toBeVisible();
      if (trigger.startsWith(".strategy")) {
        await page.locator(".paperHead>.dropdown select").selectOption("nuke");
        await expect(page.locator(".inkRoster button").last()).toBeInViewport({
          ratio: 0.97,
        });
      }
      expect(
        await page
          .locator("dialog")
          .evaluate((d) => d.scrollWidth - d.clientWidth),
      ).toBeLessThanOrEqual(1);
      await page.keyboard.press("Escape");
      await expect(b).toBeFocused();
    }
  }
});

test("the same match respects the profile URL, even for opponents and missing ratings", async ({
  page,
}) => {
  const roster = Array.from({ length: 10 }, (_, i) => ({
    id: crypto.randomUUID(),
    name: "Test" + crypto.randomUUID().slice(0, 7),
    kills: i + 3,
    deaths: 8,
    assists: 2,
    adr: 60 + i,
    hs: 25,
    rating: i === 1 ? 1.72 : null,
    swing: i === 1 ? 1.8 : null,
    flashes: 2,
    flashed: 1,
    entries: 1,
    attempts: 3,
    utility: 20,
    won1v1: 0,
    won1v2: 0,
    played1v1: 0,
    played1v2: 0,
  }));
  const matchId = "1-" + crypto.randomUUID();
  const teams = [
    { score: 13, players: roster.slice(0, 5) },
    { score: 6, players: roster.slice(5) },
  ];
  const identifiers: string[] = [];
  await page.route("**/api/faceit", async (route) => {
    const q = route.request().postDataJSON();
    if (q.type === "history") {
      const p = roster.find((x) => x.name === q.name)!;
      const won = teams[0].players.includes(p);
      await route.fulfill({
        json: {
          player: {
            id: p.id,
            name: p.name,
            level: won ? 7 : null,
            elo: null,
            region: "",
          },
          matches: [
            {
              ...p,
              id: matchId,
              win: won,
              map: "Mirage",
              time: 600,
              rounds: 19,
              score: won ? [13, 6] : [6, 13],
              rating: null,
              swing: null,
              series: false,
            },
          ],
          partial: false,
          next: null,
        },
      });
    } else {
      identifiers.push(q.playerId);
      await route.fulfill({ json: { boards: [{ map: "Mirage", teams }] } });
    }
  });
  await page.goto("/");
  for (const i of [1, 9]) {
    const player = roster[i];
    await page
      .locator(".search input")
      .fill("https://www.faceit.com/en/players/" + player.name + "/stats/cs2");
    await page.locator(".search button").click();
    await expect(page.locator(".identity h1")).toHaveText(player.name);
    await expect(page.locator(".game")).toHaveAttribute(
      "data-result",
      i === 1 ? "win" : "loss",
    );
    await page.locator(".openMatch").click();
    await expect(page.locator(".homeSide .me th")).toHaveAttribute(
      "title",
      player.name,
    );
    await expect(page.locator(".homeSide h3 b")).toHaveText(
      i === 1 ? "13" : "6",
    );
    await expect(page.locator(".homeSide .me .grade")).toHaveText(
      i === 1 ? "1.72" : "N/A",
    );
    await page.keyboard.press("Escape");
    if (i === 1) await expect(page.locator(".game .grade")).toHaveText("1.72");
    else await expect(page.locator(".game")).not.toContainText("1.72");
    await page.locator("button.brand").click();
  }
  expect(identifiers).toEqual([roster[1].id, roster[9].id]);
});

test("the replay shortcut explains how to open the right demo and finds a profile", async ({
  page,
  browserName,
}) => {
  await page.route("**/api/faceit", (r) =>
    r.fulfill({
      json: {
        player: {
          id: "p1",
          name: "SampleName",
          elo: null,
          region: "EU",
          level: null,
        },
        matches: [],
      },
    }),
  );
  await page.goto("/");
  const btn = page.locator(".demoShortcut");
  await btn.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("li")).toHaveCount(3);
  if (browserName === "chromium") await accessibility(page);
  await page.keyboard.press("Escape");
  await expect(btn).toBeFocused();
  await btn.press("Enter");
  const query = dialog.locator("input");
  await query.fill(
    "https://www.faceit.com/en/cs2/room/1-11111111-1111-1111-1111-111111111111",
  );
  await query.press("Enter");
  await expect(dialog.getByRole("alert")).toBeVisible();
  await query.fill("SampleName");
  await query.press("Enter");
  await expect(page.locator(".profile h1")).toContainText("SampleName");
  await expect(page.locator(".tabs button").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
