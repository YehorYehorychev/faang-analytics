import { test, expect } from "@playwright/test";
import { basename } from "node:path";

test("local CS2 replay stays on device and matches the selected scoreboard", async ({
  page,
}) => {
  const name = process.env.FAANG_TEST_PROFILE;
  const file = process.env.FAANG_TEST_DEMO;
  test.skip(
    !name || !file,
    "Opt in locally with a profile and its original FACEIT download.",
  );
  test.setTimeout(180000);
  const match = basename(file!).match(/^(\d+-[\da-f-]{36})/i)?.[1];
  expect(!!match).toBe(true);
  await page.goto("/");
  await page.locator("input").fill(name!);
  const first = page.waitForResponse((r) => r.url().endsWith("/api/faceit"));
  await page.locator("input").press("Enter");
  const data = await (await first).json();
  const index = data.matches.findIndex((m: { id: string }) => m.id === match);
  expect(index).toBeGreaterThanOrEqual(0);
  await page.locator(".game").nth(index).click();
  const upload = page.locator("input[type=file]");
  await expect(upload).toHaveCount(1);
  const invalid = Buffer.from("not a CS2 demo file");
  await upload.setInputFiles({
    name: "dummy.dem.zst",
    mimeType: "application/octet-stream",
    buffer: invalid,
  });
  await expect(page.locator("dialog [role=alert]")).toBeVisible();
  let network = 0;
  page.on("request", (req) => {
    const target = new URL(req.url());
    if (req.method() !== "GET" || target.origin !== new URL(page.url()).origin)
      network++;
  });
  await upload.setInputFiles(file!);
  await expect(page.locator(".importing .flight img")).toBeVisible();
  await expect(page.locator(".importing .shimmer").first()).toBeVisible();
  await expect(page.locator(".film canvas")).toBeVisible({ timeout: 120000 });
  const rounds = data.matches[index].score.reduce(
    (a: number, b: number) => a + b,
    0,
  );
  await expect(page.locator(".roundMenu option")).toHaveCount(rounds);
  await expect(page.locator(".people button")).toHaveCount(10);
  await page.locator(".roundMenu button").last().click();
  await expect(page.locator(".roundMenu select")).toHaveValue("1");
  await page.locator(".people button").last().click();
  await expect(page.locator(".people button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".pairPicker option")).toHaveCount(6);
  await page.locator(".pairPicker select").selectOption("0");
  await expect(page.locator(".film h3 small")).toBeVisible();
  await page.locator(".transport select").selectOption("2");
  const range = page.locator("[type=range]");
  await range.fill("2");
  await page.locator(".transport button").click();
  await expect
    .poll(async () => Number(await range.inputValue()))
    .toBeGreaterThan(2.2);
  await page.locator(".transport button").click();
  for (const width of [320, 390, 600, 768, 900, 1366, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    const rect = await range.boundingBox();
    expect(rect?.width).toBeGreaterThan(54);
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await page.locator(".viewHeader .segmented button").last().click();
  const options = page.locator(".choices select");
  await expect(page.locator(".heatPanel canvas")).toBeVisible();
  await expect(page.locator("figcaption span")).toContainText(String(rounds));
  let count = 0;
  for (const side of ["2", "3"]) {
    await options.first().selectOption(side);
    count += Number(
      (await page.locator("figcaption span").innerText()).split(" ").at(-1),
    );
  }
  expect(count).toBe(rounds);
  await options.nth(2).selectOption("10");
  await options.nth(3).selectOption("deaths");
  await options.last().selectOption("30");
  for (const width of [320, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  expect(network).toBe(0);
  await page.locator(".viewHeader > .icon").click();
  await expect(upload).toHaveCount(1);
});
