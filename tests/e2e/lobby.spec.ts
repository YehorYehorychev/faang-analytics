import { test, expect } from "@playwright/test";
import { accessibility } from "./accessibility";
import { estimate, type Squad } from "../../src/lobby";
const team = (name: string): Squad => ({
  name,
  rating: null,
  cores: [{ members: [1, 2], games: 3, wins: 2 }],
  players: Array.from({ length: 5 }, (_, i) => ({
    name: "test" + i,
    level: i ? 5 : null,
    elo: null,
    failed: false,
    total: 170,
    streak: -3,
    utility: {
      usage: 0.8,
      success: 0.49,
      flash: 0.45,
      blind: 0.32,
      damage: 3.5,
    },
    form: {
      kills: 160,
      deaths: 110,
      assists: 44,
      games: 10,
      wins: 7,
      rounds: 200,
      rating: null,
      damage: 15400,
    },
  })),
});
test("veto link, two independent predictions, unranked, utility and unavailable data", async ({
  page,
  browserName,
}) => {
  const id = "1-11111111-1111-1111-1111-111111111111";
  const teams = [team("One"), team("Two")];
  teams[1].players[4].form.damage = 18000;
  teams[0].players[2].form.kills = 220;
  teams[1].players[0].utility!.damage = 6;
  teams[1].players[0].utility!.flash = 0.7;
  let n = 0;
  await page.route("**/api/faceit", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      type: "lobby",
      match: id,
    });
    return route.fulfill({
      json: {
        id,
        archive: false,
        cutoff: Date.now(),
        teams,
        meetings: [
          {
            id: "1-22222222-2222-2222-2222-222222222222",
            map: "mirage",
            at: 1700000000000,
            winners: [1, 2],
            losers: [5, 6],
          },
        ],
        official: n++ ? null : 0.52,
        estimate: { p: 0.471, ranked: false, coverage: 10, reason: null },
        maps: [
          {
            map: "Mirage",
            samples: teams.map((t, i) => ({
              ...t.players[0].form,
              unique: 9,
              players: 5,
              established: 4,
              medianAdr: i ? 85 : 70,
              balancedRate: i ? 0.6 : 0.4,
            })),
          },
          { map: "Ancient", samples: teams.map((t) => t.players[0].form) },
        ],
      },
    });
  });
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("faang-theme", "light"));
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(page.locator("html")).toHaveCSS("color-scheme", "dark");
  await expect(page.locator(".themeChoice")).toHaveCount(0);
  if (browserName === "chromium") await accessibility(page);
  await page
    .locator(".search input")
    .fill("https://www.faceit.com/en/cs2/room/" + id);
  await page.locator(".search button").click();
  await expect(page.locator(".forecastNav")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator(".statsNav")).not.toHaveAttribute("aria-current");
  await expect(page.locator(".odds strong")).toHaveText([
    "52%",
    "48%",
    "47.1%",
    "52.9%",
  ]);
  await expect(page.locator(".memberHead")).toHaveCount(10);
  await expect(page.locator(".teamProfiles li")).toHaveCount(10);
  await expect(page.locator(".teamProfiles li b").first()).toHaveText("77.0");
  const ranks = page.locator(".teamProfiles");
  const leaders = ranks.locator("ol li:first-child .edgeValue");
  await expect(leaders.last()).toHaveText("90.0");
  await expect(leaders.last()).toHaveAttribute("data-edge", "ahead");
  await expect(leaders.first()).toHaveAttribute("data-edge", "behind");
  await expect(ranks.locator("li:nth-child(2) b[data-edge]")).toHaveCount(0);
  await page.locator(".edgeToolbar select").selectOption({ label: "K/D" });
  await expect(leaders.first()).toHaveAttribute("data-edge", "ahead");
  await expect(ranks.locator("li").first()).toContainText("test2");
  await expect(page.locator(".memberHead small")).toHaveCount(2);
  await expect(page.locator(".memberHead .levelBadge")).toHaveCount(8);
  await expect(page.locator(".memberHead .levelBadge").first()).toHaveAttribute(
    "src",
    "/icons/faceit/5.svg",
  );
  await page.locator(".clubs button").last().click();
  await expect(page.locator(".clubs button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  if (browserName === "chromium") await accessibility(page);
  for (const width of [320, 390, 800, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const i of [1, 2, 3, 0]) {
      await page.locator(".lobbyTabs button").nth(i).click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBeTruthy();
      if (i === 1) {
        await expect(page.locator(".lineups").first()).toContainText("0.45");
        await expect(
          page.locator(".metricPair").first().locator("b").last(),
        ).toHaveAttribute("data-edge", "ahead");
        await expect(
          page.locator(".metricPair").nth(2).locator("b[data-edge]"),
        ).toHaveCount(0);
      }
      if (i === 2) await expect(page.locator(".cohort")).toHaveCount(2);
      if (i === 3) {
        await expect(page.locator(".pairLine")).toHaveText([
          /Mirage/,
          /Ancient/,
        ]);
        await expect(page.locator(".veto [data-signal=keep]")).toHaveCount(1);
        await page.locator(".veto input").check();
        await expect(page.locator(".pairLine")).toHaveText([/Mirage/]);
        await page.locator(".veto input").uncheck();
        if (width === 390 && browserName === "chromium")
          await accessibility(page);
      }
    }
  }
  await page.locator(".lobbyTabs button").nth(2).click();
  const past = page.locator(".meetings");
  const player = past.locator("select");
  await expect(player).toHaveValue("5");
  await expect(past.locator("li")).toHaveCount(1);
  await expect(past.locator(".meetingRecord strong")).toHaveText("0 / 1");
  await player.selectOption("1");
  await expect(past.locator(".meetingRecord strong")).toHaveText("1 / 0");
  await expect(past.locator("a")).toHaveAttribute(
    "href",
    "https://www.faceit.com/en/cs2/room/1-22222222-2222-2222-2222-222222222222",
  );
  if (browserName === "chromium") await accessibility(page);
  await player.selectOption("4");
  await expect(past.locator("li")).toHaveCount(0);
  await page.locator(".roomTitle button").click();
  await expect(page.locator(".odds strong")).toHaveText([
    "N/A",
    "N/A",
    "47.1%",
    "52.9%",
  ]);
  if (browserName === "chromium") await accessibility(page);
  await page.locator(".brand").click();
  await expect(page.locator(".hero")).toBeVisible();
  await page.locator(".card").last().click();
  await page
    .locator(".cardSearch input")
    .fill("https://www.faceit.com/en/cs2/room/" + id);
  await page.locator(".cardSearch button").click();
  await expect(page.locator(".lobby")).toBeVisible();
  await expect(page.locator("main")).toBeFocused();
  await expect(page.locator("dialog")).toHaveCount(0);
  await page.locator(".brand").click();
  await page.locator(".roomShortcut").click();
  await expect(page).toHaveURL(/#forecast$/);
  // With intercepted requests Playwright's Firefox reload can append a second
  // #forecast history entry. Exercise a browser reload and verify one Back.
  const entries = await page.evaluate(() => history.length);
  await Promise.all([
    page.waitForEvent("load"),
    page.evaluate(() => location.reload()),
  ]);
  expect(await page.evaluate(() => history.length)).toBe(entries);
  await expect(page.locator("#roomLink")).toBeFocused();
  await page.locator("#roomLink").fill("https://example.com/cs2/room/" + id);
  await page.locator(".forecastEntry button").click();
  await expect(page.locator("#roomError")).toBeVisible();
  if (browserName === "chromium") await accessibility(page);
  await page
    .locator("#roomLink")
    .fill("https://www.faceit.com/en/cs2/room/" + id);
  await page.locator("#roomLink").press("Enter");
  await expect(page.locator(".lobby")).toBeVisible();
  await page.locator(".forecastNav").click();
  await expect(page.locator(".lobby")).toBeVisible();
  await page.getByRole("button", { name: "Another match" }).click();
  await expect(page.locator("#roomLink")).toHaveValue("");
  await page.goBack();
  await expect(page.locator(".hero")).toBeVisible();
});
test("map zoom and panning preserve tactical coordinates on every map", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".strategyRow button").click();
  const paper = page.locator(".paper"),
    map = page.locator(".paperHead > .dropdown select");
  const rail = paper.locator(".zoomRail"),
    board = paper.locator(".inkCanvas");
  for (const value of await map
    .locator("option")
    .evaluateAll((os) => os.map((o) => (o as HTMLOptionElement).value))) {
    await map.selectOption(value);
    await expect(rail.locator("input")).toHaveValue("1");
    await rail.locator(".magnify").click();
    await expect(rail.locator("input")).toHaveValue("2");
    await rail.locator("input").press("End");
    await expect(rail.locator("input")).toHaveValue("4");
  }
  await map.selectOption("nuke");
  await rail.locator(".magnify").click();
  await board.click();
  const mark = board.locator("[data-shape]");
  await expect(mark).toHaveCount(1);
  const coords = await mark.innerHTML();
  await rail.locator("button").first().click();
  const b = (await board.boundingBox())!,
    x = b.x + b.width / 2,
    y = b.y + b.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 35, y + 10, { steps: 5 });
  await page.mouse.up();
  await expect(mark).toHaveCount(1);
  expect(await mark.innerHTML()).toEqual(coords);
  const mb = (await mark.boundingBox())!;
  expect(mb.x + mb.width / 2).toBeGreaterThan(x + 20);
  await rail.locator(".magnify").click();
  await expect(rail.locator("input")).toHaveValue("1");
});

test("partial form reports four real values and explains the forecast from either side", async ({
  page,
  browserName,
}) => {
  const id = "1-33333333-3333-3333-3333-333333333333";
  const teams: [Squad, Squad] = [team("Blue"), team("Gold")];
  const cutoff = Date.UTC(2026, 4, 10);
  teams[1].players.forEach(({ form }, i) => {
    form.wins = 3;
    form.damage = [20000, 18000, 14000, 12000, 0][i];
  });
  const missing = teams[1].players[4];
  missing.form = {
    games: 0,
    wins: 0,
    rounds: 0,
    damage: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    rating: null,
  };
  missing.previousAt = cutoff - 95 * 86400000;
  await page.route("**/api/faceit", (route) =>
    route.fulfill({
      json: {
        id,
        archive: true,
        teams,
        cutoff,
        maps: [],
        meetings: [],
        official: 0.5,
        estimate: estimate(teams, true),
      },
    }),
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/");
  await page
    .locator(".search input")
    .fill("https://www.faceit.com/en/cs2/room/" + id + "/scoreboard");
  await page.locator(".search button").click();
  await page.locator(".forecastCard summary").click();
  const wr = page.locator('[data-driver="wr"] dd');
  await expect(wr).toHaveText(/^\+/);
  await expect(page.locator(".drivers div")).toHaveCount(4);
  await expect(page.locator(".missingHistory")).toContainText("Previous game");
  await page.locator(".clubs button").last().click();
  await expect(wr).toHaveText(/^−/);
  await expect(page.locator(".driverHead b")).toHaveText("Gold");
  for (const row of ["Median ADR", "Mean ADR"]) {
    const line = page.locator(".teamMean .pairLine").filter({ hasText: row });
    await expect(line.locator("b")).toHaveText(["77.0", "80.0"]);
    await expect(line.locator("small")).toHaveText(["5/5", "4/5"]);
    await expect(line.locator("[data-edge]")).toHaveCount(0);
  }
  for (const label of ["AVG", "KDA"]) {
    await page.locator(".edgeToolbar select").selectOption({ label });
    const help = page.locator(".edgeNote[role=status]");
    await expect(help).toContainText("Average kills per match");
    await expect(help).toContainText("(kills + assists) / deaths");
    await expect(
      page.locator(".teamProfiles ol").first().locator("li b").first(),
    ).toHaveText(label === "AVG" ? "16.0" : "1.85");
  }
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  if (browserName === "chromium") await accessibility(page);
});
