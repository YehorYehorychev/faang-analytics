import { test, expect } from "@playwright/test";
import { accessibility } from "./accessibility";

test("opponent pistol positions use only earlier verified demos for the chosen side and map", async ({
  page,
  browserName,
}) => {
  const id = (n: number) =>
    "1-00000000-0000-0000-0000-" + String(n).padStart(12, "0");
  const demo = (n: number, data = "positions") => ({
    name: id(n) + "-1-1.dem.zst",
    buffer: Buffer.from(data),
    mimeType: "application/octet-stream",
  });
  const form = {
    games: 12,
    kills: 100,
    deaths: 110,
    assists: 20,
    damage: 10000,
    rounds: 150,
    wins: 6,
    rating: null,
  };
  const teams = ["Blue", "Orange"].map((name) => ({
    name,
    cores: [],
    rating: null,
    players: Array.from({ length: 5 }, (_, i) => ({
      name: name + i,
      level: 4,
      elo: null,
      total: 120,
      utility: null,
      streak: 1,
      failed: false,
      form,
    })),
  }));
  const games = [
    [5, 6, 7, 8],
    [5, 6, 7, 8, 9],
    [1, 3],
    [5, 6, 7],
    [5],
    [5],
  ].map((slots, i) => ({
    id: id(i + 1),
    slots,
    at: 1700000000000 + i,
    map: i === 3 ? "nuke" : "dust2",
  }));
  const calls: string[] = [];
  await page.context().route("**/src/replay/read.worker.ts*", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      body: (await response.text()).replace(
        "/src/replay/parse.ts",
        "/tests/e2e/demoFixture.ts",
      ),
    });
  });
  await page.route("**/api/faceit", (route) => {
    const q = route.request().postDataJSON();
    if (q.type === "lobby")
      return route.fulfill({
        json: {
          id: id(10),
          archive: true,
          cutoff: 1700000000500,
          teams,
          meetings: [],
          official: null,
          estimate: { p: null, coverage: 0, reason: "sample" },
          maps: [],
          scouting: { pick: "dust2", games },
        },
      });
    expect(q).toEqual({ type: "scout", room: id(10), match: q.match });
    calls.push(q.match);
    const slots = games.find((g) => g.id === q.match)!.slots.slice();
    while (slots.length < 10) slots.push(-1);
    return route.fulfill({
      json: {
        slots,
        review: {
          names: Array.from({ length: 10 }, (_, i) => "Historical" + i),
          score: [13, 3],
          me: 0,
          map: "Dust2",
        },
      },
    });
  });
  await page.goto("/");
  await page
    .locator(".search input")
    .fill("https://www.faceit.com/en/cs2/room/" + id(10));
  await page.locator(".search button").click();
  const tabs = page.locator(".lobbyTabs button");
  await tabs.nth(4).click();
  await expect(page.getByText(/Choose your team above to see/)).toBeVisible();
  await page.locator(".forecastCard .clubs button").first().click();
  const root = page.locator(".scouting");
  const picker = root.locator("header input");
  await expect(root.locator("header select")).toHaveValue("dust2");
  const opened: string[] = [];
  await page.context().route("https://www.faceit.com/**", (route) => {
    opened.push(route.request().url());
    return route.fulfill({
      contentType: "text/html",
      body: "<title>Fixture room</title>",
    });
  });
  for (const k of [2, 1]) {
    const room = page.context().waitForEvent("page");
    await root.locator(".scoutNext").click();
    const tab = await room;
    await tab.waitForLoadState();
    expect(opened.at(-1)).toBe("https://www.faceit.com/en/cs2/room/" + id(k));
    await tab.close();
  }
  await expect(root.locator(".scoutSources li a").first()).toHaveAttribute(
    "href",
    "https://www.faceit.com/en/cs2/room/" + id(2),
  );
  await picker.setInputFiles([
    demo(1),
    demo(1),
    demo(3),
    demo(4),
    demo(10),
    demo(5, "bad"),
  ]);
  await expect(root.getByRole("alert")).toContainText("does not match");
  await expect(root.locator(".scoutShape")).toContainText(
    "Individual estimate",
  );
  await expect(root.locator(".scoutAverages b")).toHaveText([
    "3",
    "1",
    "0",
    "1",
  ]);
  await picker.setInputFiles([demo(2)]);
  await expect(root.locator(".scoutShape li strong")).toHaveText(
    "3 A · 1 Mid · 1 B",
  );
  const prediction = root.locator(".scoutPistol");
  await expect(prediction.locator("h4").first()).toContainText(
    "3 A · 1 Mid · 1 B",
  );
  await expect(prediction.locator("h4").last()).toContainText("—");
  await expect(prediction.locator("li").first()).toContainText("2 / 2");
  await prediction.getByRole("button", { name: "R1 + R13" }).click();
  await expect(prediction.locator("h4").last()).toContainText(
    "0 A · 0 Mid · 5 B",
  );
  await expect(root.locator(".scoutSources li").first()).toContainText(
    "13–3 · R1 CT",
  );
  const side = root.locator(".scoutFilters button");
  const round = root.locator(".scoutFilters select").first();
  await expect(round).toHaveValue("pistol");
  await expect(root.getByRole("checkbox")).toBeChecked();
  const openers = root.locator(".scoutOpening button");
  await expect(openers).toHaveCount(6);
  await openers.nth(1).click();
  await expect(round).toHaveValue("second");
  await openers.first().click();
  await expect(round).toHaveValue("pistol");
  await side.last().click();
  await expect(root.locator(".scoutShape li strong")).toHaveText(
    "0 A · 0 Mid · 5 B",
  );
  await side.first().click();
  await round.selectOption("opening");
  await expect(root.locator(".scoutShape li")).toHaveCount(2);
  await root.getByRole("checkbox").uncheck();
  await expect(root.locator(".scoutRoster>button strong").first()).toHaveText(
    "4 / 6",
  );
  await root.locator(".scoutRoster>button").first().click();
  await expect(root.locator("canvas")).toHaveAccessibleName(
    "Heatmap · Orange0",
  );
  await root.locator(".scoutSources .showLineup").nth(1).click();
  const historic = root.locator(".historicTeam");
  await expect(historic.locator(".currentPin")).toHaveCount(4);
  await expect(historic.locator(".matePin")).toHaveCount(1);
  await expect(historic.locator(".scoutRoster>button")).toHaveCount(5);
  await expect(historic.locator(".scoutRoster>button").last()).toContainText(
    "Historical4",
  );
  await expect(historic.locator(".scoutMap")).toContainText(
    "3 A · 1 Mid · 1 B",
  );
  await historic.locator(".scoutRoster>button").last().click();
  await expect(historic.locator(".matePin")).toHaveAttribute("opacity", "1");
  await historic
    .getByRole("combobox", { name: "Demo round" })
    .selectOption("12");
  await expect(historic.locator(".scoutMap")).toContainText("T · R13");
  await expect(historic.locator(".scoutMap")).toContainText("5 B");
  await historic.getByRole("button", { name: "30 sec" }).click();
  await expect(historic.locator(".scoutMap")).toContainText("No frame");
  await historic.getByRole("button", { name: "10 sec" }).click();
  if (browserName === "chromium") await accessibility(page);
  for (const lang of ["uk", "ru", "en"]) {
    await page.locator("nav select").selectOption(lang);
    for (const width of [320, 375, 768, 1440]) {
      await page.setViewportSize({ width, height: 980 });
      expect(
        await root.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBeTruthy();
    }
  }
  await tabs.first().click();
  await tabs.nth(4).click();
  await expect(root.locator("header")).toContainText("2 / 4");
  await root.locator("header select").selectOption("nuke");
  await expect(root.locator("canvas")).toHaveCount(0);
  await root.locator("header select").selectOption("dust2");
  await picker.setInputFiles(demo(6, "hold"));
  await root.getByRole("button", { name: /Cancel/ }).click();
  await expect(root.locator("header")).toContainText("2 / 4");
  await root.locator(".scoutSources li button").first().click();
  await expect(root.locator(".scoutShape")).toContainText(
    "Individual estimate",
  );
  expect(calls).toEqual([id(1), id(5), id(2), id(6)]);
  await page.evaluate((id) => {
    Object.defineProperty(window, "showDirectoryPicker", {
      configurable: true,
      value: async () => ({
        name: "Demos",
        getFileHandle: async (name: string) => {
          if (name !== id + "-1-1.dem.zst")
            throw new DOMException("missing", "NotFoundError");
          return { getFile: async () => new File(["positions"], name) };
        },
      }),
    });
  }, id(2));
  await tabs.first().click();
  await tabs.nth(4).click();
  await root.getByRole("button", { name: "Watch folder" }).click();
  await expect(root.locator("header")).toContainText("2 / 4");
  await root.getByRole("button", { name: "Stop watching" }).click();
  await expect(
    root.getByRole("button", { name: "Watch folder" }),
  ).toBeVisible();
  expect(calls).toEqual([id(1), id(5), id(2), id(6), id(2)]);
});
