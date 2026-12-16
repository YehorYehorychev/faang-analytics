import { test, expect } from "@playwright/test";
import { accessibility } from "./accessibility";
import { cancelFilePicker } from "./filePicker";
import { existsSync } from "node:fs";
import { basename } from "node:path";
import { calibration, radarName, slug } from "../../src/replay/map";

test("CS2 replay stays on device and matches the selected scoreboard", async ({
  page,
  browserName,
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
  await page.locator(".openMatch").nth(index).click();
  const upload = page.locator("input[type=file]");
  await expect(upload).toHaveCount(1);
  const room = page.locator(".fileRow .demoRoom");
  await expect(room).toHaveAttribute(
    "href",
    "https://www.faceit.com/en/cs2/room/" + match,
  );
  await expect(room).toHaveAttribute("target", "_blank");
  await expect(room).toHaveAttribute("rel", "noopener noreferrer");
  await cancelFilePicker(
    page.locator(".fileRow .primary"),
    ".dem,.zst,.gz,.zip",
  );
  const invalid = Buffer.from("not a CS2 demo file");
  await page.locator(".demoSource").evaluate((el) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["not a CS2 demo file"], "dummy.dem.zst"));
    el.dispatchEvent(
      new DragEvent("drop", {
        bubbles: true,
        cancelable: true,
        dataTransfer: transfer,
      }),
    );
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
  await expect(page.locator(".importing .shimmer")).toHaveCount(0);
  await expect(page.locator(".importing [role=progressbar]")).toBeVisible();
  await expect(page.locator(".film canvas")).toBeVisible({ timeout: 120000 });
  const rounds = data.matches[index].score.reduce(
    (a: number, b: number) => a + b,
    0,
  );
  await expect(page.locator(".roundMenu option")).toHaveCount(rounds);
  await expect(page.locator(".people button")).toHaveCount(10);
  const emblems = page.locator(".people h3 .sideEmblem");
  await expect(emblems).toHaveCount(2);
  expect(
    (
      await emblems.evaluateAll((els) =>
        els.map((e) => e.getAttribute("data-side")),
      )
    ).sort(),
  ).toEqual(["ct", "t"]);
  const gear = page.locator(".people img[data-gear]");
  await expect(gear.first()).toBeVisible();
  await gear.evaluateAll(async (icons) => {
    await Promise.all(icons.map((icon) => (icon as HTMLImageElement).decode()));
  });
  const map = slug(data.matches[index].map);
  const notes = page.locator(".film .fieldNote");
  const lower =
    (await notes.locator("select").count()) &&
    (await notes.locator("select").inputValue()) === "lower";
  const filename = radarName(map, lower ? "lower" : "upper");
  const hasRadar = existsSync("local/radars/" + filename);
  const base = hasRadar
    ? "radar"
    : calibration(map)?.[3] && !lower
      ? "diagram"
      : "terrain";
  if (calibration(map)) {
    await expect(notes).toHaveAttribute("data-background", base);
    if (!hasRadar)
      await expect(notes.locator(".radarSource")).toHaveAttribute(
        "href",
        "https://github.com/akiver/cs-demo-manager/blob/main/static/images/maps/cs2/radars/" +
          filename,
      );
    if (base !== "terrain") {
      const choices = notes.locator(".radarStyles button");
      await expect(choices).toHaveCount(2);
      await choices.first().click();
      await expect(notes).toHaveAttribute("data-background", "terrain");
      await choices.last().click();
      await expect(notes).toHaveAttribute("data-background", base);
    }
  }
  if (lower !== 0 && hasRadar) {
    const menu = notes.locator("select");
    const original = await menu.inputValue(),
      other = original === "upper" ? "lower" : "upper";
    await menu.selectOption(other);
    await page.locator(".viewHeader .segmented button").nth(1).click();
    const heatFloor = page.locator(".heatPanel .fieldNote select");
    await expect(heatFloor).toHaveValue(other);
    await heatFloor.selectOption(original);
    await page.locator(".viewHeader .segmented button").first().click();
    await expect(menu).toHaveValue(original);
    await expect(notes).toHaveAttribute("data-background", base);
  }
  const canvas = page.locator(".film canvas");
  await expect(page.locator(".gameClock")).toBeVisible();
  const toggleBoard = page.locator(".drawBtn");
  await toggleBoard.click();
  const ink = page.locator(".inkCanvas");
  const timeBefore = await page.locator(".timeline input").inputValue();
  await ink.focus();
  await ink.press("Enter");
  await ink.press("ArrowRight");
  await ink.press("Enter");
  await expect(ink.locator('[data-kind="drawPen"]')).toHaveCount(1);
  await expect(page.locator(".timeline input")).toHaveValue(timeBefore);
  await ink.press("Control+z");
  await expect(ink.locator('[data-kind="drawPen"]')).toHaveCount(0);
  await expect(ink.locator("[data-shape]")).toHaveCount(10);
  const bounds = (await ink.boundingBox())!;
  const cx = bounds.x + bounds.width / 2,
    cy = bounds.y + bounds.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + 50, cy + 44, { steps: 8 });
  await page.mouse.up();
  await expect(ink.locator('[data-kind="drawPen"]')).toHaveCount(1);
  await page.locator(".roundMenu select").selectOption("1");
  await expect(ink.locator('[data-kind="drawPen"]')).toHaveCount(0);
  await page.locator(".roundMenu select").selectOption("0");
  await expect(ink.locator('[data-kind="drawPen"]')).toHaveCount(1);
  const review = page.locator(".reviewTab");
  await review.click();
  await page.locator(".coachNotes summary").click();
  await page.locator(".coachNotes input").fill("First position");
  await page.locator(".coachNotes .primary").click();
  await expect(page.locator(".openMark")).toContainText("First position");
  await page.locator(".openMark").click();
  await expect(ink.locator('[data-kind="drawPen"]')).toHaveCount(1);
  await page.locator(".saveReplay").click();
  await page.locator(".saveScheme input").fill("Review");
  await page.locator(".saveBtn").click();
  await expect(page.locator(".saveArea [role=status]")).toBeVisible();
  await page.locator(".saveScheme .icon").click();
  await page.keyboard.press("Escape");
  await expect(ink).toHaveCount(0);
  const names = page.locator(".namesToggle");
  await expect(names).toHaveAttribute("aria-pressed", "true");
  const nameSnapshot = () =>
    canvas.evaluate((el) => (el as HTMLCanvasElement).toDataURL());
  const named = await nameSnapshot();
  await names.click();
  await expect(names).toHaveAttribute("aria-pressed", "false");
  await expect.poll(async () => (await nameSnapshot()) !== named).toBe(true);
  await expect(page.locator(".people button")).toHaveCount(10);
  await page.keyboard.press("n");
  await expect(names).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await nameSnapshot()) === named).toBe(true);
  expect(await canvas.getAttribute("title")).toBeNull();
  await canvas.click();
  await expect(canvas).toHaveClass("pannable");
  await page.locator(".magnify").click();
  await canvas.dblclick();
  await expect(page.locator(".magnify")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(canvas).toHaveClass("pannable");
  await page.locator(".magnify").click();
  await expect(canvas).toHaveClass("zoomable");
  const radarFile = page.locator(".film .fieldNote input[type=file]");
  if (await radarFile.count()) {
    await radarFile.setInputFiles({
      name: "invalid.png",
      mimeType: "image/png",
      buffer: invalid,
    });
    await expect(page.locator(".film .fieldNote [role=alert]")).toBeVisible();
    const image = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 512;
      return canvas.toDataURL("image/png").split(",")[1];
    });
    const blank = {
      mimeType: "image/png",
      buffer: Buffer.from(image, "base64"),
    };
    const wrong = map === "nuke" ? "de_mirage.png" : "de_nuke_lower.png";
    await radarFile.setInputFiles({ name: wrong, ...blank });
    await expect(notes.locator("[role=alert]")).toContainText(".png");
    await expect(notes).toHaveAttribute("data-background", base);
    await radarFile.setInputFiles([
      { name: filename, ...blank },
      { name: wrong, ...blank },
    ]);
    await expect(page.locator(".film .fieldNote .swapRadar")).toHaveCount(0);
    await page.locator(".film .fieldNote button").click();
    await expect(page.locator(".film .swapRadar")).toBeVisible();
    await expect(notes).toHaveAttribute("data-background", base);
  }
  const start = page.locator(".roundMenu select");
  const me = page.locator(".people button[data-me]");
  await expect(me).toHaveAccessibleName(/You/);
  await expect(me).toHaveAccessibleDescription(/Your team/);
  await expect(
    page.locator(".people .squad1 button").first(),
  ).toHaveAccessibleDescription(/Opponents/);
  const marker = (group: string) =>
    page.locator(".people " + group + " button > b").first();
  const checkSides = async () => {
    for (const group of [".squad0", ".squad1"]) {
      const side = await page
        .locator(".people " + group + " .sideEmblem")
        .getAttribute("data-side");
      await expect(marker(group)).toHaveCSS("border-radius", "50%");
      await expect(marker(group)).toHaveCSS(
        "background-color",
        side === "ct" ? "rgb(99, 202, 255)" : "rgb(255, 202, 84)",
      );
    }
  };
  await start.selectOption("0");
  await checkSides();
  if (rounds > 12) {
    await start.selectOption("12");
    await checkSides();
    await start.selectOption("0");
  }
  await expect(page.locator(".roundsRail button").first()).toHaveAccessibleName(
    /Round 1.+(Win|Loss)/i,
  );
  const zoomButton = page.locator(".screen .magnify");
  await zoomButton.click();
  const mapCanvas = page.locator(".mapStage canvas");
  const playhead = page.locator(".timeline input");
  const position = await playhead.inputValue();
  const pixels = () =>
    mapCanvas.evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  const before = await pixels();
  await mapCanvas.focus();
  await mapCanvas.press("ArrowRight");
  expect((await pixels()) === before).toBe(false);
  expect(await playhead.inputValue()).toBe(position);
  await zoomButton.click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator(".people button").last()).toBeInViewport({
    ratio: 0.97,
  });
  const last = page.locator(".duels button").last();
  if (await last.count()) {
    const slider = page.locator(".transport input[type=range]");
    await slider.fill((await slider.getAttribute("max"))!);
    await expect(last).toHaveAttribute("aria-current", "time");
    await page.setViewportSize({ width: 375, height: 812 });
    await expect
      .poll(() =>
        last.evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <=
            el.parentElement!.getBoundingClientRect().bottom + 1,
        ),
      )
      .toBe(true);
    await slider.fill("0");
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  await expect(start).toHaveValue("0");
  const lastRound = String(rounds - 1);
  await start.selectOption(lastRound);
  await page.locator(".transport select").selectOption("0.25");
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [812, 375],
    [768, 1024],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        page.locator(".roundsRail [aria-pressed=true]").evaluate((el) => {
          const a = el.getBoundingClientRect(),
            b = el.parentElement!.getBoundingClientRect();
          return a.left >= b.left - 1 && a.right <= b.right + 1;
        }),
      )
      .toBe(true);
    await expect(page.locator(".transport button")).toBeInViewport({
      ratio: 0.98,
    });
    const checks = await page
      .locator(".roundMenu select, .transport select")
      .evaluateAll((fields) =>
        fields.map((el) => {
          const r = el.getBoundingClientRect(),
            svg = el.nextElementSibling!;
          const icon = svg.getBoundingClientRect(),
            style = getComputedStyle(el);
          return (
            Math.abs((r.top + r.bottom - icon.top - icon.bottom) / 2) < 1 &&
            r.right - icon.right >= 7 &&
            parseFloat(style.paddingRight) > r.right - icon.left + 3 &&
            style.appearance === "none" &&
            getComputedStyle(svg).pointerEvents === "none"
          );
        }),
      );
    expect(checks).toEqual([true, true]);
  }
  await start.selectOption("0");
  await page.locator(".transport select").selectOption("1");
  await page.setViewportSize({ width: 1280, height: 800 });
  if (browserName === "chromium") await accessibility(page);
  const guide = page.locator(".viewHeader .tools button").first();
  await guide.press("Enter");
  await expect(page.locator(".guidePanel[open]")).toBeVisible();
  if (browserName === "chromium") await accessibility(page);
  await page.keyboard.press("Escape");
  await expect(guide).toBeFocused();
  await page.locator(".economyBtn").click();
  await expect(page.locator(".ecoTeams .ecoLine b")).toHaveCount(10);
  await expect(page.locator(".ecoTeams .selfTag")).toHaveText("You");
  await expect(
    page.locator(".economySheet .utilityLegend .utilGlyph"),
  ).toHaveCount(6);
  const masks = await page
    .locator(".economySheet .utilityLegend .utilGlyph > span")
    .evaluateAll(async (els) =>
      Promise.all(
        els.map(async (el) => {
          const css = getComputedStyle(el);
          const src = css.maskImage.match(/^url\(["']?([^"']+?)["']?\)$/)?.[1];
          if (!src) return "";
          const image = new Image();
          image.src = src;
          await image.decode();
          return src;
        }),
      ),
    );
  expect(masks).not.toContain("");
  expect(new Set(masks).size).toBe(6);
  if (browserName === "chromium") await accessibility(page);
  await page.keyboard.press("Escape");
  await expect(page.locator(".economySheet")).toHaveCount(0);
  await expect(page.locator(".economyBtn")).toBeFocused();
  await page.locator(".timeline input").press("n");
  await page.locator(".roundMenu button").last().click();
  await expect(page.locator(".roundMenu select")).toHaveValue("1");
  await expect(names).toHaveAttribute("aria-pressed", "false");
  expect(
    await page.evaluate(() => localStorage.getItem("faang-show-names")),
  ).toBe("off");
  await names.click();
  await page.locator(".people button").last().click();
  await expect(page.locator(".people button").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator(".pairPicker option")).toHaveCount(6);
  await page.locator(".pairPicker select").selectOption("0");
  await expect(page.locator(".film .feed h3 small")).toBeVisible();
  await page.locator(".transport select").selectOption("2");
  const range = page.locator(".transport input[type=range]");
  await range.fill("2");
  if (await radarFile.count()) {
    const loadRadar = notes.locator(".swapRadar");
    await expect(loadRadar).toHaveAccessibleName(/radar.*PNG.*WebP/i);
    await cancelFilePicker(loadRadar, "image/png,image/webp");
    await expect(start).toHaveValue("1");
    await expect(range).toHaveValue("2");
    await expect(notes).toHaveAttribute("data-background", base);
    await expect(page.locator(".pairPicker select")).toHaveValue("0");
  }
  await range.blur();
  await page.keyboard.press("Period");
  await expect
    .poll(async () => Number(await range.inputValue()))
    .toBeCloseTo(2.0625, 3);
  await page.keyboard.press("Comma");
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
  await page.locator(".viewHeader .segmented button").nth(1).click();
  const options = page.locator(".choices select");
  await expect(page.locator(".heatPanel canvas")).toBeVisible();
  const contrast = page.locator(".thermalKey button");
  await expect(contrast).toHaveAccessibleName(/high contrast/i);
  if ((await contrast.getAttribute("aria-pressed")) === "true")
    await contrast.click();
  await contrast.click();
  await expect(contrast).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".heatPanel canvas")).toHaveAccessibleDescription(
    /Brighter/,
  );
  if (browserName === "chromium") await accessibility(page);
  await contrast.click();
  if (hasRadar)
    await expect(page.locator(".heatPanel .fieldNote")).toHaveAttribute(
      "data-background",
      "radar",
    );
  await expect(page.locator("figcaption span")).toContainText(String(rounds));
  let count = 0;
  for (const side of ["2", "3"]) {
    await options.first().selectOption(side);
    count += Number(
      (await page.locator("figcaption span").innerText()).split(" ").at(-1),
    );
  }
  expect(count).toBe(rounds);
  await page.locator(".teamLens button").nth(1).click();
  await expect(page.locator(".lanes button").first()).toBeVisible();
  await options.nth(1).selectOption("10");
  await page.locator(".layerLens button").last().click();
  await options.last().selectOption("30");
  await options.first().selectOption("0");
  await expect(page.locator(".eventRatio strong")).toBeVisible();
  const moment = page.locator(".eventJumps button").first();
  if (await moment.count()) {
    await page.setViewportSize({ width: 375, height: 812 });
    const roundIndex =
      Number((await moment.locator("b").innerText()).slice(1)) - 1;
    await moment.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await moment.click();
    await expect(page.locator(".roundMenu select")).toHaveValue(
      String(roundIndex),
    );
    await expect(page.locator(".film canvas")).toBeInViewport();
    await expect
      .poll(() => page.locator("dialog .panel").evaluate((el) => el.scrollTop))
      .toBe(0);
    await page.locator(".viewHeader .segmented button").nth(1).click();
    await expect(options.nth(1)).toHaveValue("10");
    await expect(options.last()).toHaveValue("30");
  }
  for (const width of [320, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 740 });
    expect(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
  }
  await review.click();
  await page.locator(".deleteMark").click();
  await expect(page.locator(".openMark")).toHaveCount(0);
  await page.locator(".undoMark").click();
  await expect(page.locator(".openMark")).toContainText("First position");
  await page.locator(".coachNotes summary").click();
  const report = page.locator(".reviewStudio .roundReport");
  const conversion = report.locator('[data-report="conversion"]');
  await conversion.click();
  await expect(conversion).toHaveAttribute("aria-expanded", "true");
  await report.locator(".caseToggle:enabled").first().click();
  await expect(conversion).toContainText("5v4");
  await expect(conversion).toContainText("4v5");
  const arrows = report.locator(
    '.caseToggle[aria-expanded="true"] .edgeValue svg',
  );
  for (const arrow of await arrows.all())
    await expect(arrow).toHaveCSS("transform", "none");
  if (browserName === "chromium") await accessibility(page);
  const opportunity = report.locator(".caseRounds button").last();
  const round = Number((await opportunity.innerText()).trim().slice(1));
  await opportunity.click();
  await expect(page.locator(".film canvas")).toBeVisible();
  await expect(page.locator(".roundMenu select")).toHaveValue(
    String(round - 1),
  );
  await review.click();
  await report.locator('[data-report="map"]').click();
  await expect(conversion).toHaveAttribute("aria-expanded", "false");
  await report.locator('[data-case="ct"]').click();
  await expect(report.locator(".caseRounds button")).toHaveCount(rounds);
  const sections = page.locator(".reviewSections button");
  for (const i of [0, 1, 2]) {
    await sections.nth(i).click();
    for (const width of [320, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 790 });
      expect(
        await page
          .locator(".reviewStudio")
          .evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBeLessThanOrEqual(1);
      expect(
        await page
          .locator(".reviewSide button")
          .first()
          .evaluate((el) => el.getBoundingClientRect().height),
      ).toBeLessThanOrEqual(44);
    }
    if (browserName === "chromium") await accessibility(page);
    if (i === 1) {
      await page.locator(".patterns select").first().selectOption("7");
      await page.locator(".pathItem").first().click();
      await expect(page.locator(".pathItem").first()).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await page.locator(".openPath").first().click();
      await expect(page.locator(".film")).toBeVisible();
      await review.click();
    }
  }
  await page.locator(".teamImpact summary").click();
  await expect(page.locator(".teamImpact .metricPair")).toHaveCount(6);
  for (const side of [1, 2, 0]) {
    await page.locator(".impact .reviewSide button").nth(side).click();
    const counts = await page
      .locator(".teamImpact .metricPair")
      .first()
      .locator("b")
      .allTextContents();
    expect(counts.map(Number).every((n) => Number.isFinite(n) && n >= 0)).toBe(
      true,
    );
    if (side === 0) expect(counts[0]).toEqual(counts[1]);
  }
  await page.locator(".impact select").first().selectOption("-2");
  const episode = page.locator(".impactList button").first();
  if (await episode.count()) {
    await episode.click();
    await expect(page.locator(".film")).toBeVisible();
  }
  const analytics = page.locator(".analyticsTab");
  await analytics.click();
  const deep = page.locator(".demoAnalytics");
  await expect(deep.locator(".utilDetail")).toHaveCount(10);
  await deep.locator(".utilDetail summary").first().click();
  await expect(deep.locator(".utilDetail[open] .utilItems>span")).toHaveCount(
    6,
  );
  const damage = deep.locator(".utilDetail[open] .utilMoments button").first();
  if (await damage.count()) {
    const n = await damage.getAttribute("data-round");
    await damage.click();
    await expect(page.locator(".roundMenu select").first()).toHaveValue(n!);
    await analytics.click();
  }
  for (const i of [1, 2, 0])
    await deep.locator(".utilSection button").nth(i).click();
  await deep.locator(".setupTab").click();
  await expect(deep.locator(".sideSetups")).toHaveCount(2);
  const sets = deep.locator(".setupTimes .segmented");
  await expect(sets.locator('[aria-pressed="true"]')).toHaveText("20 s");
  const sites = deep.locator(".siteBoard");
  await expect(sites.locator(".attackCard")).toHaveCount(2);
  const siteSummary = await sites.innerText();
  const matchup = deep.locator(".defenseSwitch button");
  const opening = deep.locator(".openingPanel");
  const pickRound = opening.locator(".roundPicker select");
  const originalViewport = page.viewportSize()!;
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await pickRound.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(pickRound).toBeFocused();
    const spacing = await pickRound.evaluate((el) => {
      const picker = el.closest(".roundPicker")!;
      const arrow = picker
        .querySelector(".dropdown > svg")!
        .getBoundingClientRect();
      const [prev, next] = Array.from(
        picker.querySelectorAll("button"),
        (button) => button.getBoundingClientRect(),
      );
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      const ring =
        parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
      return {
        inset: box.right - arrow.right,
        clearance:
          Math.min(box.left - prev.right, next.left - box.right) - ring,
        ring,
      };
    });
    expect(spacing.inset).toBeGreaterThanOrEqual(8);
    expect(spacing.ring).toBeGreaterThanOrEqual(2);
    expect(spacing.clearance).toBeGreaterThanOrEqual(2);
  }
  await page.setViewportSize(originalViewport);
  for (const defender of [1, 0, 1]) {
    await deep
      .locator('.defenseSwitch button[data-ct="' + defender + '"]')
      .click();
    await expect(opening.locator('.roundMap[data-side="3"]')).toHaveAttribute(
      "data-squad",
      String(defender),
    );
    await expect(opening.locator('.roundMap[data-side="2"]')).toHaveAttribute(
      "data-squad",
      String(1 - defender),
    );
    await expect(opening.locator(".setupMini")).toHaveCount(2);
    const picker = opening.locator(".roundPicker button");
    const next = (await picker.last().isEnabled())
      ? picker.last()
      : picker.first();
    if (await next.isEnabled()) {
      const original = await pickRound.inputValue();
      await next.click();
      await expect(pickRound).not.toHaveValue(original);
      await pickRound.selectOption(original);
    }
    for (const tick of [1, 2, 3, 0])
      await sets.locator("button").nth(tick).click();
  }
  await expect(sites).toHaveText(siteSummary, { useInnerText: true });
  const trip = sites.locator(".siteEvents").first();
  if (await trip.count()) {
    await trip.locator("summary").press("Enter");
    const cue = trip.locator(".pickOpening").first();
    const wanted = await cue.getAttribute("data-round");
    await cue.click();
    await expect(pickRound).toHaveValue(wanted!);
    await opening.locator(".watchSetup").click();
    await expect(page.locator(".roundMenu select").first()).toHaveValue(
      wanted!,
    );
    await analytics.click();
    await trip.locator("summary").click();
  }
  for (const selector of [".siteEvents", ".setupLosses"]) {
    const detail = deep.locator(selector).first();
    if (!(await detail.count())) continue;
    await detail.locator("summary").click();
    const moment = detail.locator("button:not(.pickOpening)").first();
    const n = await moment.getAttribute("data-round");
    await moment.click();
    await expect(page.locator(".roundMenu select").first()).toHaveValue(n!);
    await analytics.click();
    await detail.locator("summary").click();
  }
  await matchup.last().click();
  const setup = deep.locator(".setupLine summary").first();
  if (await setup.count()) {
    await setup.click();
    const target = deep
      .locator(".setupLine[open] .setupExamples button")
      .first();
    const n = await target.getAttribute("data-round");
    await target.click();
    await expect(page.locator(".roundMenu select").first()).toHaveValue(n!);
    await analytics.click();
    await expect(deep.locator(".setupLine[open]")).toBeVisible();
  }
  await page.locator(".viewHeader .subBtn").click();
  await page.locator(".statsTools .segmented button").nth(2).click();
  await expect(page.locator(".utilityReport .apiLine[data-self]")).toHaveCount(
    10,
  );
  await expect(page.locator(".statsTools .scoreAction")).toHaveAttribute(
    "href",
    /scoreboard\/utility$/,
  );
  await page.locator(".openAnalytics").click();
  await expect(deep).toBeVisible();
  expect(network).toBe(0);
  const remove = page.locator(".viewHeader > .icon");
  await remove.click();
  await expect(page.locator(".removePanel .subBtn")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(deep).toBeVisible();
  await expect(remove).toBeFocused();
  await remove.press("Enter");
  await page.locator(".removePanel .subBtn").click();
  await expect(remove).toBeFocused();
  await expect(deep).toBeVisible();
  await remove.click();
  await page.locator(".removePanel .primary").click();
  await expect(upload).toHaveCount(1);
});
test("a win and a loss open together, with a jump to the marked round", async ({
  page,
}) => {
  const {
    FAANG_TEST_PROFILE: name,
    FAANG_TEST_DEMO: loss,
    FAANG_TEST_WIN: win,
  } = process.env;
  test.skip(
    !name || !loss || !win,
    "Requires opposite results for the selected player on the same map.",
  );
  test.setTimeout(240000);
  // Exercise the hosted toolbar even on a developer machine with private PNGs.
  await page.route("**/__radars/*", (route) =>
    route.fulfill({ status: 204, body: "" }),
  );
  await page.goto("/");
  await page.locator("input").fill(name!);
  const res = page.waitForResponse((r) => r.url().endsWith("/api/faceit"));
  await page.locator("input").press("Enter");
  const data = await (await res).json();
  await page.locator(".tabs button").last().click();
  const selectors = page.locator(".versus select");
  const links = page.locator(".pairFiles .demoRoom");
  for (let i = 0; i < 2; i++) {
    const id = await selectors.nth(i).inputValue();
    await expect(links.nth(i)).toHaveAttribute(
      "href",
      "https://www.faceit.com/en/cs2/room/" + id,
    );
  }
  const left = await selectors.first().inputValue();
  await page.locator(".swap").click();
  await expect(links.last()).toHaveAttribute(
    "href",
    "https://www.faceit.com/en/cs2/room/" + left,
  );
  await page.locator(".tabs button").first().click();
  for (const file of [loss!, win!]) {
    const index = data.matches.findIndex((m: { id: string }) =>
      basename(file).startsWith(m.id),
    );
    expect(index).toBeGreaterThanOrEqual(0);
    await page.locator(".openMatch").nth(index).click();
    await page.locator("input[type=file]").setInputFiles(file);
    await expect(page.locator(".film canvas")).toBeVisible({ timeout: 90000 });
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog")).toHaveCount(0);
  }
  await page.locator(".tabs button").nth(1).click();
  const { map } = data.matches.find((m: { id: string }) =>
    basename(loss!).startsWith(m.id),
  );
  await page
    .locator(".mapgrid article")
    .filter({ has: page.locator("h3", { hasText: map }) })
    .locator(".openMapReport")
    .click();
  const report = page.locator(".mapReportBody");
  await expect(report.locator(".mapSources button")).toHaveCount(2);
  await report.locator('[data-case="ct"]').click();
  for (const source of ["#1", "#2"]) {
    await expect(
      report.locator(".caseRounds button").filter({ hasText: source }).first(),
    ).toBeVisible();
  }
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: 390, height: 844 });
  await report
    .locator(".caseToggle")
    .last()
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  expect(await page.locator("dialog").evaluate((el) => el.scrollTop)).toBe(0);
  await expect(page.locator("dialog header button").first()).toBeInViewport({
    ratio: 1,
  });
  await page.keyboard.press("Escape");
  await expect(report).toHaveCount(0);
  await page.setViewportSize(viewport);
  await page.locator(".tabs button").last().click();
  const pair = page.locator(".paired");
  await expect(pair.locator("canvas")).toHaveCount(2);
  await page.locator(".forecastNav").click();
  await expect(pair).toBeHidden();
  await expect(page.locator("#roomLink")).toBeVisible();
  await page.goBack();
  await expect(pair).toBeVisible();
  await expect(pair.locator("canvas")).toHaveCount(2);
  await page.locator(".coachPairs summary").click();
  const align = page.locator(".alignPair").first();
  if (await align.count()) {
    await align.click();
    await expect(page.locator(".alignedHint")).toBeVisible();
    const synced = page.locator(".syncPanel canvas");
    const before = await synced.evaluateAll((cs) =>
      cs.map((c) => Number(c.getAttribute("data-time"))),
    );
    await page.locator(".syncControls input").fill("1");
    const after = await synced.evaluateAll((cs) =>
      cs.map((c) => Number(c.getAttribute("data-time"))),
    );
    for (const i of [0, 1]) expect(after[i] - before[i]).toBeCloseTo(1);
    await page.locator(".alignedHint button").click();
    await expect(synced.first()).toHaveAttribute("data-time", "0");
    await expect(synced.last()).toHaveAttribute("data-time", "0");
    await page.keyboard.press("Escape");
  }
  await page.locator(".syncOpen").click();
  const duo = page.locator(".syncPanel canvas");
  await expect(duo).toHaveCount(2);
  await page.locator(".syncControls input").fill("3");
  await page.locator(".syncPlay").click();
  await expect
    .poll(async () => Number(await duo.first().getAttribute("data-time")))
    .toBeGreaterThan(3.4);
  await page.locator(".syncPlay").click();
  const sameTime = await duo.evaluateAll((cs) =>
    cs.map((el) => el.getAttribute("data-time")),
  );
  expect(sameTime[0]).toEqual(sameTime[1]);
  await page.locator(".syncSummary select").first().selectOption("7");
  await page.keyboard.press("Escape");
  await expect(duo).toHaveCount(0);
  const pick = pair.locator(".zoneReview select").first();
  const previous = await pick.inputValue();
  await pair
    .locator("canvas")
    .first()
    .click({ position: { x: 3, y: 3 } });
  await expect(pick).toHaveValue(previous);
  await pair.locator(".choices select").first().selectOption("2");
  const teams = pair.locator(".teamLens button");
  await teams.nth(1).click();
  await expect(teams.nth(1)).toHaveAttribute("aria-pressed", "true");
  await pair.locator(".layerLens button").nth(1).click();
  await expect(pair.locator(".contacts button").first()).toBeVisible();
  await pair.locator(".layerLens button").first().click();
  await pair.locator(".choices select").last().selectOption("30");
  await expect(pair.locator(".zoneResults section")).toHaveCount(2);
  await expect(pair.locator(".lanes")).toHaveCount(2);
  await pair.locator(".choices select").first().selectOption("3");
  await pair
    .locator(".lanes")
    .first()
    .getByRole("button", { name: /^B / })
    .click();
  const via = pair.locator(".byRoute button").first();
  if (await via.count()) {
    await via.click();
    await expect(pair.locator(".routeChip")).toHaveCount(2);
    await via.click();
  }
  await pair.locator(".choices select").first().selectOption("2");
  const mark = pair.locator(".visitList button").first();
  const expected =
    Number((await mark.locator("span").innerText()).slice(1)) - 1;
  await mark.click();
  await expect(page.locator(".film canvas")).toBeVisible();
  await expect(page.locator(".roundMenu select")).toHaveValue(String(expected));
  await expect(page.locator(".people button[aria-pressed=true]")).toHaveCount(
    1,
  );
  await expect(page.locator(".mapActions .radarSource")).toBeVisible();
  for (const width of [
    320, 375, 390, 395, 568, 640, 681, 730, 768, 812, 820, 901, 1024, 1280,
    1440, 1920,
  ]) {
    const height =
      width === 568 ? 320 : width === 812 ? 375 : width > 900 ? 720 : 820;
    await page.setViewportSize({ width, height });
    const obstructed = await page
      .locator(".mapActions :is(button,select,a)")
      .evaluateAll((controls) =>
        controls
          .filter((el) => {
            const b = el.getBoundingClientRect();
            if (!b.width) return false;
            const y = b.top + b.height / 2;
            const hit = document.elementFromPoint(b.left + b.width / 2, y);
            const deck = document
              .querySelector(".deck")!
              .getBoundingClientRect();
            return (
              !el.contains(hit) ||
              b.bottom > deck.top + 1 ||
              b.left < 0 ||
              b.right > innerWidth + 1
            );
          })
          .map((el) => el.className),
      );
    expect(obstructed, "covered controls at " + width).toEqual([]);
    const alignment = await page
      .locator(".panel")
      .first()
      .evaluate((panel) => {
        const bounds = (selector: string) =>
          panel.querySelector(selector)!.getBoundingClientRect();
        const title = bounds(":scope > header h2");
        const back = bounds(".viewHeader .subBtn");
        const center = (box: DOMRect) => box.y + box.height / 2;
        const row = [
          back,
          bounds(":scope > header button"),
          bounds(".viewHeader > .icon"),
          bounds(".viewHeader .tools button"),
        ];
        return {
          // The title is visually hidden on short, narrow landscape screens.
          gap: title.width > 1 ? title.left - back.right : null,
          offset: Math.max(
            ...row.map((b) => Math.abs(center(b) - center(title))),
          ),
        };
      });
    if (alignment.gap !== null)
      expect(alignment.gap, "map title gap at " + width).toBeGreaterThanOrEqual(
        11,
      );
    expect(alignment.offset, "header alignment at " + width).toBeLessThan(1);
    const collisions = await page.locator("dialog").evaluate((d) => {
      const items = Array.from(
        d.querySelectorAll(
          ".panel>header h2,.panel>header button,.viewHeader button,.roundMenu button,.roundMenu select,.clockScore strong,.gameClock,.drawBtn,.mapActions button,.mapActions a,.mapActions select,.mapActions input[type=range],.transport button,.timeline input,.transport select,.economyBtn",
        ),
      )
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .filter((x) => x.rect.width);
      const overlaps: string[] = [];
      for (const [index, { el, rect: a }] of items.entries())
        for (const { el: other, rect: b } of items.slice(index + 1)) {
          if (
            Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
            Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
          ) {
            overlaps.push(
              [el, other]
                .map((x) =>
                  [
                    x.className,
                    x.getAttribute("aria-label"),
                    x.getBoundingClientRect().x,
                    x.getBoundingClientRect().y,
                  ].join(" "),
                )
                .join(" / "),
            );
          }
        }
      return overlaps;
    });
    expect(collisions, "header width " + width).toEqual([]);
  }
  await page.locator(".compareReplay").click();
  await expect(teams.nth(1)).toHaveAttribute("aria-pressed", "true");
  const filters = pair.locator(".choices select");
  await filters.nth(1).selectOption("10");
  await filters.first().selectOption("0");
  const second = pair
    .locator(".zoneResults section")
    .nth(1)
    .locator(".visitList button");
  const zones = await pick.locator("option").count();
  for (let index = 0; index < zones && !(await second.count()); index++) {
    await pick.selectOption({ index });
  }
  const area = await pick.inputValue();
  const right = await selectors.last().inputValue();
  await second.first().click();
  await expect(page.locator(".film canvas")).toBeVisible();
  await page.locator(".compareReplay").click();
  await expect(selectors.last()).toHaveValue(right);
  await expect(filters.nth(1)).toHaveValue("10");
  await expect(filters.last()).toHaveValue("30");
  await expect(pick).toHaveValue(area);
  await filters.first().selectOption("3");
  await pair.locator(".layerLens button").last().click();
  await expect(pair.locator(".eventRatio")).toHaveCount(2);
  const tops = await pair
    .locator(".thermal canvas")
    .evaluateAll((maps) => maps.map((el) => el.getBoundingClientRect().top));
  expect(Math.abs(tops[0] - tops[1])).toBeLessThan(1);
  await filters.first().selectOption("0");
  await filters.last().selectOption("0");
  await filters.nth(1).selectOption("-1");
  await pair.locator(".teamLens button").first().click();
  const openings = pair.locator(".openingToggle");
  await openings.click();
  const lists = pair.locator(".openingReview");
  if (await lists.count()) {
    await lists.first().locator("summary").click();
    const y = await pair
      .locator(".thermal canvas")
      .evaluateAll((maps) => maps.map((el) => el.getBoundingClientRect().top));
    expect(Math.abs(y[0] - y[1])).toBeLessThan(1);
    const jump = pair
      .locator(".openingReview[open] .openingList button")
      .first();
    const n = Number((await jump.locator("b").innerText()).slice(1));
    await jump.click();
    await expect(page.locator(".roundMenu select")).toHaveValue(String(n - 1));
    await expect(page.locator(".people [aria-pressed=true]")).toHaveCount(0);
    await page.locator(".compareReplay").click();
    await expect(openings).toHaveAttribute("aria-pressed", "true");
  }
  await openings.click();
  await filters.nth(1).selectOption("10");
  const moments = pair.locator(".eventJumps select").first();
  if (await moments.count()) {
    const last = moments.locator("option").last();
    const round = Number((await last.innerText()).split(" ")[0].slice(1)) - 1;
    await moments.selectOption((await last.getAttribute("value"))!);
    await expect(page.locator(".roundMenu select")).toHaveValue(String(round));
  }
});
