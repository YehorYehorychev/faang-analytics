import { expect, test, type Page } from "@playwright/test";
import { accessibility } from "./accessibility";

const id = (n: number) =>
  "1-00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const file = (n: number, data = "ok") => ({
  name: id(n) + ".dem.zst",
  buffer: Buffer.from(data),
  mimeType: "application/octet-stream",
});

async function profile(page: Page, wrongPlayer?: string) {
  const boards: string[] = [];
  const people = Array.from({ length: 10 }, (_, i) => ({
    id: "p" + i,
    name: "Member" + i,
    kills: 11,
    deaths: 12,
    assists: 3,
    adr: 77,
    hs: 40,
  }));
  const rows = Array.from({ length: 32 }, (_, i) => ({
    ...people[0],
    id: id(i),
    time: 1797114500 - i * 4100,
    win: i === 0 ? null : i % 2 === 1,
    finished: i > 0,
    series: false,
    map: i % 2 ? "Mirage" : "Nuke",
    rounds: 22,
    score: i % 2 ? [13, 9] : [9, 13],
  }));
  await page.route("**/api/faceit", async (route) => {
    const q = route.request().postDataJSON();
    if (q.type === "history")
      return route.fulfill({
        json: {
          player: { id: "p0", name: q.name, level: 7, region: "EU", elo: 1400 },
          matches: q.offset ? rows.slice(30) : rows.slice(0, 30),
          next: q.offset ? null : { before: 1800000000, offset: 30 },
          partial: false,
        },
      });
    boards.push(q.match);
    const row = rows.find((m) => m.id === q.match)!;
    await route.fulfill({
      json: {
        boards: [
          {
            map: row.map,
            teams: [
              { score: row.score[0], players: people.slice(0, 5) },
              { score: row.score[1], players: people.slice(5) },
            ],
          },
        ],
        review: {
          playerId: q.match === wrongPlayer ? "another" : "p0",
          map: row.map,
          me: 0,
          names: people.map((m) => m.name),
          score: row.score,
        },
      },
    });
  });
  await page.goto("/");
  await page.locator(".search input").fill("Member0");
  await page.locator(".search input").press("Enter");
  await page.locator(".segmented button").nth(1).click();
  await page.getByRole("button", { name: "Last 30" }).click();
  await expect(page.locator(".sampleList > div")).toHaveCount(30);
  await expect(page.locator(".playerInsights header")).toContainText("0 / 30");
  return boards;
}

// Firefox exposes the worker request but not its nested module requests.
// Redirect just the decoder import, keeping the real worker and summaries.
async function syntheticDemos(page: Page) {
  await page.context().route("**/src/replay/read.worker.ts*", async (route) => {
    const response = await route.fetch();
    const worker = await response.text();
    const body = worker.replace(
      "/src/replay/parse.ts",
      "/tests/e2e/demoFixture.ts",
    );
    await route.fulfill({ response, body });
  });
}

test("last 30 verifies a batch, isolates failed files and retains counts across tabs and languages", async ({
  page,
  browserName,
}) => {
  await syntheticDemos(page);
  const boards = await profile(page, id(4));
  const root = page.locator(".playerInsights");
  const upload = root.locator("input[type=file]");
  await expect(root.locator(".entryDeaths strong")).toHaveText("—");
  await upload.setInputFiles([
    file(0),
    file(1),
    file(1),
    file(2),
    file(3, "bad"),
    file(4),
    file(30),
    file(31),
  ]);
  await expect(root.locator("header")).toContainText("3 / 30");
  expect(boards).toEqual([id(1), id(2), id(3), id(4), id(30)]);
  await expect(root.locator(".notice")).toContainText(
    "2 / Already included · 1",
  );
  await expect(root.getByRole("alert")).toContainText("does not match");
  await expect(root.getByRole("alert")).toContainText("Replay unavailable");
  await expect(root.locator(".entryDeaths strong")).toHaveText("37.5%");
  await expect(root.locator(".entryDeaths")).toContainText("3 / 8");
  await expect(root.locator(".tradedDeaths strong")).toHaveText("50%");
  await expect(root.locator(".tradedDeaths")).toContainText("3 / 6");
  await expect(root.locator(".positionGrid tbody tr")).toHaveCount(2);
  await expect(root.locator(".positionGrid tbody tr").first()).toContainText(
    "Nuke",
  );
  await expect(root.locator(".bestArea").first()).toContainText("Outside");
  await expect(root.locator(".bestArea").nth(1)).toContainText("+2");
  await upload.setInputFiles([file(3)]);
  await expect(root.locator("header")).toContainText("4 / 30");
  await page.locator(".tabs button").first().click();
  await expect(root).toHaveCount(0);
  await page.getByRole("button", { name: "Last 30" }).click();
  if (browserName === "chromium") await accessibility(page);
  for (const lang of ["en", "ru", "uk"]) {
    await page.locator("nav select").selectOption(lang);
    await expect(root.locator(".tradedDeaths")).toContainText("4 / 8");
    for (const width of [320, 375, 525, 671, 768, 1440]) {
      await page.setViewportSize({ width, height: 960 });
      const overflow = await page
        .locator(
          ".tabs, .sampleList, .positionGrid, .playerInsights, .positionGrid td",
        )
        .evaluateAll((nodes) =>
          nodes
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.className),
        );
      expect(overflow, lang + " at " + width).toEqual([]);
    }
  }
  await root.locator(".sampleList .icon").first().click();
  await expect(root.locator("header")).toContainText("3 / 30");
  await page.locator(".brand").click();
  await page.locator(".search input").press("Enter");
  await page.getByRole("button", { name: "Останні 30" }).click();
  await expect(root.locator("header")).toContainText("0 / 30");
});

test("cancellation stops the queue and a single renamed file also updates the sample", async ({
  page,
}) => {
  await syntheticDemos(page);
  const boards = await profile(page);
  await page
    .locator(".playerInsights input")
    .setInputFiles([file(1, "hold"), file(2)]);
  await page.getByRole("button", { name: /50%.*Cancel/ }).click();
  await expect(page.locator(".playerInsights header")).toContainText("0 / 30");
  expect(boards).toEqual([id(1)]);
  await page.locator(".sampleList button").first().click();
  await page
    .locator("dialog input[type=file]")
    .setInputFiles({ ...file(1), name: "renamed.dem" });
  await expect(page.locator(".playerInsights header")).toContainText("1 / 30");
  await page.keyboard.press("Escape");
  await expect(page.locator(".playerInsights .entryDeaths")).toContainText(
    "1 / 2",
  );
});

test("a corrupt recording never contributes to the last 30", async ({
  page,
}) => {
  await profile(page);
  await page.locator(".playerInsights input").setInputFiles(file(1, "invalid"));
  await expect(page.locator(".playerInsights [role=alert]")).toBeVisible();
  await expect(page.locator(".playerInsights header")).toContainText("0 / 30");
});

test("a full batch counts 30 games once and survives a profile refresh", async ({
  page,
}) => {
  await syntheticDemos(page);
  const boards = await profile(page);
  const files = Array.from({ length: 30 }, (_, i) => file(i + 1));
  const upload = page.locator(".playerInsights input");
  await upload.setInputFiles(files);
  const header = page.locator(".playerInsights header [role=status]");
  await expect(header).toContainText("30 / 30", { timeout: 45000 });
  const refresh = page.waitForResponse(
    (res) =>
      res.url().endsWith("/api/faceit") &&
      res.request().postDataJSON().offset === 30,
  );
  await page.locator(".profile > .icon").click();
  await refresh;
  await expect(header).toContainText("30 / 30");
  await upload.setInputFiles(files);
  await expect(page.locator(".playerInsights .notice")).toContainText(
    "Already included · 30",
  );
  expect(boards).toHaveLength(30);
  await expect(page.locator(".playerInsights .entryDeaths")).toContainText(
    "30 / 75",
  );
});
