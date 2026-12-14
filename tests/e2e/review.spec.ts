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
  const spinner = page.locator(".flight img");
  await expect(spinner).toHaveCSS("animation-name", "flight");
  await expect(page.locator(".loader .shimmer").first()).toBeVisible();
  const a = await spinner.evaluate((el) => getComputedStyle(el).transform);
  await expect
    .poll(() => spinner.evaluate((el) => getComputedStyle(el).transform))
    .not.toBe(a);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(spinner).toHaveCSS("animation-name", "none");
  unblock();
  await expect(page.getByRole("alert")).toContainText("Too many");
  await expect(spinner).toHaveCount(0);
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
  await games.first().click();
  await expect(page.locator("dialog .roster")).toHaveCount(2);
  await expect(page.locator("dialog .me")).toHaveCount(1);
  for (const w of [320, 390, 800, 1440]) await fit(page, w);
  await page.keyboard.press("Escape");
  await page.locator(".tabs button").nth(1).click();
  await expect(page.locator(".mapgrid article").first()).toBeVisible();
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
    await expect(page.locator(".statLine")).toHaveCount(14);
    await expect(
      page.locator(".statLine").filter({ hasText: /Round Swing|K−D/ }),
    ).toHaveCount(1);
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
    rating: i % 2 ? 1.9 : 0.75,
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
    won1v1: 1,
    played1v1: 2,
    won1v2: 0,
    played1v2: 0,
  }));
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
  await page.route("**/api/faceit", async (r) => {
    requests++;
    const body = r.request().postDataJSON();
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
                  rating: null,
                  swing: null,
                  win: true,
                  score: [13, 10],
                },
              ],
              next: null,
              partial: false,
            }
          : { boards: [{ map: "Arena", teams }] },
    });
  });
  await page.goto("/");
  await page.locator("input").fill("Member0");
  await page.locator("input").press("Enter");
  await expect(page.locator(".profileRank svg")).toHaveAccessibleName(
    "Level 7",
  );
  await page.locator(".game").first().click();
  await expect(page.locator(".gameTable .swing")).toHaveCount(10);
  await expect(page.locator(".me .swing")).toHaveText("−12.77%");
  await expect(page.locator(".game .swing").first()).toHaveText("−12.77%");
  await expect(page.locator(".game .swing").last()).toHaveText("—");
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
  await page.locator(".statsTools .segmented button").last().click();
  await expect(page.locator(".detailTable tfoot").first()).toContainText(
    "5 / 10",
  );
  await expect(page.locator("a.scoreAction")).toHaveAttribute(
    "href",
    /test\/scoreboard$/,
  );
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
    const badge = page.locator(".profileRank svg");
    await expect(badge).toHaveAccessibleName("Level " + i);
    await expect(badge.locator("text")).toHaveText("" + i);
    for (const w of [320, 1280]) {
      await fit(page, w);
      await expect(badge).toBeVisible();
      expect(
        await badge.evaluate((el) => {
          const svg = el as SVGSVGElement;
          const r = svg.querySelector("text")!.getBBox();
          return (
            r.x >= 4 && r.x + r.width <= 32 && r.y > 1 && r.y + r.height < 35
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
