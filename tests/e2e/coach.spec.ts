import { test, expect } from "@playwright/test";
import pkg from "../../package.json" with { type: "json" };
const { version } = pkg;
import { accessibility } from "./accessibility";
import { cancelFilePicker } from "./filePicker";
test("cancelling radar import keeps unsaved tactics and Escape still closes the board", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".strategyRow button").click();
  const board = page.locator(".inkCanvas");
  await board.click();
  const marker = board.locator('[data-kind="drawPlayer"]');
  await expect(marker).toHaveCount(1);
  await cancelFilePicker(
    page.locator(".playbook .swapRadar"),
    "image/png,image/webp",
  );
  await expect(marker).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(board).toHaveCount(0);
  await expect(page.locator(".strategyRow button")).toBeVisible();
});

test("local playbook, moving markers, map and floor isolation and saved plans", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  await expect(page.locator(".releaseStamp")).toContainText("v" + version);
  await expect(page.locator(".byline")).toHaveText("Made by Team_InVis1ble");
  await expect(page.locator("footer .inviteLink")).toHaveAttribute(
    "href",
    "https://discord.gg/KYRpfEwwQy",
  );
  await expect(page.locator(".language option")).toHaveText([
    "English",
    "Українська",
    "Русский",
  ]);
  for (const width of [320, 390, 510, 720, 768, 920, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(
      await page.locator(".card").evaluateAll((cards) =>
        cards.every((c) => {
          const b = c.getBoundingClientRect(),
            a = c.querySelector(".featureArt")!.getBoundingClientRect();
          return (
            a.right <= b.right - 5 &&
            a.left >= b.left + 4 &&
            a.bottom <= b.bottom &&
            a.top >= b.top
          );
        }),
      ),
    ).toBe(true);
  }
  await page.locator(".strategyRow button").click();
  const board = page.locator(".inkCanvas");
  const mark = (kind: string) => board.locator('[data-kind="' + kind + '"]');
  const tool = (kind: string) => page.locator('[data-tool="' + kind + '"]');
  await expect(board).toBeVisible();
  const r = (await board.boundingBox())!;
  const x = r.x + r.width / 2,
    y = r.y + r.height / 2;
  const drag = async (a: number, b: number, c: number, d: number) => {
    await page.mouse.move(a, b);
    await page.mouse.down();
    await page.mouse.move(c, d, { steps: 10 });
    await page.mouse.up();
  };
  await page.mouse.click(x, y);
  await drag(x, y, x + 88, y + 27);
  await expect(mark("drawPlayer")).toHaveCount(1);
  await expect(mark("drawPlayer").locator("text")).toHaveText("1");
  await tool("drawPen").click();
  await drag(x - 62, y, x + 35, y + 70);
  await tool("drawArrow").click();
  await drag(x + 43, y - 40, x - 35, y - 118);
  for (const [i, kind] of [
    "drawSmoke",
    "drawFire",
    "drawHe",
    "drawFlash",
  ].entries()) {
    await expect(tool(kind).locator(".utilGlyph")).toBeVisible();
    await tool(kind).click();
    await page.mouse.click(x - 140 + i * 72, y - 42);
    await expect(mark(kind).locator("image")).toHaveAttribute(
      "href",
      /^data:image\/png/,
    );
  }
  await tool("drawErase").click();
  await page.mouse.click(x - 140, y - 42);
  await expect(mark("drawSmoke")).toHaveCount(0);
  await page.keyboard.press("Control+z");
  await expect(mark("drawSmoke")).toHaveCount(1);
  await tool("drawClear").click();
  await expect(board.locator("[data-shape]")).toHaveCount(0);
  await tool("drawUndo").click();
  await expect(board.locator("[data-shape]")).toHaveCount(7);
  await tool("drawRedo").click();
  await expect(board.locator("[data-shape]")).toHaveCount(0);
  await tool("drawUndo").click();
  await page.locator(".saveScheme input").fill("Plan A");
  await page.locator(".saveBtn").click();
  await expect(page.locator(".savedRow")).toHaveCount(1);
  await page.locator(".saveScheme input").fill("Second");
  await page.locator(".saveBtn").click();
  await expect(page.locator(".savedRow")).toHaveCount(2);
  if (browserName === "chromium") await accessibility(page);
  const map = page.locator(".paperHead>.dropdown select");
  await map.selectOption("nuke");
  await expect(board.locator("[data-shape]")).toHaveCount(0);
  await expect(page.locator(".savedRow")).toHaveCount(0);
  await page.mouse.click(x, y);
  await expect(board.locator("[data-shape]")).toHaveCount(1);
  const floor = page.locator(".paperHead .fieldNote select");
  await floor.selectOption("lower");
  await expect(board.locator("[data-shape]")).toHaveCount(0);
  await floor.selectOption("upper");
  await expect(board.locator("[data-shape]")).toHaveCount(1);
  await page.reload();
  await page.locator("nav .tacticOpen").click();
  await page.locator(".openPlan").last().click();
  await expect(board.locator("[data-shape]")).toHaveCount(7);
  await expect(page.locator(".saveScheme input")).toHaveValue("Plan A");
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [768, 980],
    [1280, 800],
  ]) {
    await page.setViewportSize({ width, height });
    expect((await board.boundingBox())!.height).toBeGreaterThan(150);
    const el = page.locator(".playbook");
    expect(
      await el.evaluate((e) => e.scrollWidth - e.clientWidth),
    ).toBeLessThanOrEqual(2);
  }
  await page.locator(".deletePlan").last().click();
  await page.locator(".deletePlan").last().click();
  await expect(page.locator(".savedRow")).toHaveCount(1);
});
test("independent 17 and 28 round menus, 7s vs 115s, side switches and per-player scope", async ({
  page,
}) => {
  const load = async (mode: string) => {
    await page.goto("/");
    await page.evaluate(async (mode) => {
      const entry = "/tests/e2e/rounds.fixture.tsx";
      (await import(entry)).show(mode);
    }, mode);
  };
  await load("dual");
  const menu = page.locator(".syncHeading select"),
    canvases = page.locator(".syncPanel canvas");
  const times = () =>
    canvases.evaluateAll((arr) =>
      arr.map((el) => Number(el.getAttribute("data-time"))),
    );
  await expect(
    page.locator(".syncSummary").first().locator("span > b"),
  ).toHaveText(["0 / 1", "1 / 1"]);
  await expect(menu.first().locator("option")).toHaveCount(17);
  await expect(menu.last().locator("option")).toHaveCount(28);
  await menu.first().selectOption("1");
  await menu.last().selectOption("27");
  const range = page.locator(".syncControls input");
  await range.fill("6");
  await expect.poll(times).toEqual([6, 6]);
  await expect(canvases.first()).toHaveAccessibleDescription(
    "C4 carrier 6 · P5",
  );
  await expect(canvases.last()).toHaveAccessibleDescription("C4 dropped");
  await page.locator(".syncControls select").selectOption("4");
  await page.locator(".syncPlay").click();
  await expect.poll(async () => (await times())[1]).toBeGreaterThan(8);
  await page.locator(".syncPlay").click();
  expect((await times())[0]).toBe(7);
  await expect(page.locator(".endMark")).toHaveCount(1);
  await range.fill("115");
  await expect.poll(times).toEqual([7, 115]);
  await expect(page.locator(".endMark")).toHaveCount(2);
  await range.fill("1");
  await expect.poll(times).toEqual([1, 1]);
  await expect(page.locator(".endMark")).toHaveCount(0);
  await menu.first().selectOption("16");
  await expect(menu.last()).toHaveValue("27");
  await expect.poll(times).toEqual([0, 0]);
  await page.locator(".syncSummary select").last().selectOption("7");
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [390, 840],
    [768, 820],
    [1280, 740],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(page.locator(".syncPlay")).toBeInViewport();
    expect(
      await canvases.evaluateAll((cs) =>
        cs.every((el) => {
          const c = el as HTMLCanvasElement;
          const data = c
            .getContext("2d")!
            .getImageData(0, 0, c.width, c.height).data;
          return (
            c.clientHeight > 70 &&
            c.clientWidth > 155 &&
            data.some((v, i) => i % 4 === 1 && v > 60)
          );
        }),
      ),
    ).toBe(true);
  }
  await load("heat");
  const per = page.locator(".heatScope");
  const side = page.locator(".choices select").first();
  await side.selectOption("2");
  const counts = () => page.locator("figcaption span").allTextContents();
  await expect.poll(counts).toEqual(["Rounds · 5", "Rounds · 16"]);
  await per.last().locator("select").first().selectOption("27");
  await expect.poll(counts).toEqual(["Rounds · 5", "Rounds · 1"]);
  await page.locator(".teamLens button").nth(1).click();
  await side.selectOption("3");
  await expect.poll(counts).toEqual(["Rounds · 5", "Rounds · 16"]);
  await per.first().locator("select").last().selectOption("8");
  await expect(per.last().locator("select").last()).toHaveValue("-1");
  await page.locator(".choices select").nth(1).selectOption("10");
  await expect.poll(counts).toEqual(["Rounds · 12", "Rounds · 12"]);
});

test("dragging beyond the tactics board keeps the player marker visible at each zoom", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator(".strategyRow button").click();
  const svg = page.locator(".inkCanvas");
  const circle = svg.locator('[data-kind="drawPlayer"] circle[stroke]').first();
  await svg.click();
  for (const zoom of ["1", "3"]) {
    await page.locator(".zoomRail input").fill(zoom);
    await page.locator(".inkRoster button").first().click();
    await svg.click();
    const center = await svg.evaluate((svg) => {
      const rect = svg.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    });
    await page.mouse.move(center.x, center.y);
    await page.mouse.down();
    await page.mouse.move(1, 1, { steps: 8 });
    await page.mouse.up();
    const edge = await circle.evaluate((el) => {
      const visible = el.closest("svg")!.getBoundingClientRect();
      const marker = el.getBoundingClientRect();
      return [marker.left - visible.left, marker.top - visible.top];
    });
    for (const margin of edge) {
      expect(margin).toBeGreaterThan(0);
      expect(margin).toBeLessThan(12);
    }
  }
});

test("both sides have round markers and smoke keeps its own tint after moving and reopening a plan", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  await page.locator(".strategyRow button").click();
  const surface = page.locator(".inkCanvas");
  const mark = surface.locator('[data-kind="drawPlayer"] circle[stroke]');
  const { width, height, x, y } = (await surface.boundingBox())!;
  const place = (fx: number, fy: number) =>
    page.mouse.click(x + width * fx, y + height * fy);
  await place(0.3, 0.32);
  await page.locator(".inkRoster button").nth(5).click();
  await place(0.7, 0.32);
  await expect(mark).toHaveCount(2);
  await expect(mark.nth(0)).toHaveAttribute("fill", "#63caff");
  await expect(mark.nth(1)).toHaveAttribute("fill", "#ffca54");
  await page.locator("[data-tool=drawSmoke]").click();
  const sides = page.locator(".smokePicker");
  await expect(sides.getByRole("button", { name: "CT" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await place(0.38, 0.52);
  await sides.getByRole("button", { name: "T", exact: true }).click();
  await place(0.62, 0.52);
  const clouds = surface.locator('[data-kind="drawSmoke"] image');
  const colors = () =>
    clouds.evaluateAll(async (images) =>
      Promise.all(
        images.map(async (node) => {
          const img = new Image();
          img.src = node.getAttribute("href")!;
          await img.decode();
          const c = document.createElement("canvas").getContext("2d")!;
          c.drawImage(img, 0, 0, 100, 100);
          const [r, , b] = c.getImageData(50, 50, 1, 1).data;
          return r > b ? "T" : "CT";
        }),
      ),
    );
  expect(await colors()).toEqual(["CT", "T"]);
  await page.mouse.move(x + width * 0.38, y + height * 0.52);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.4, y + height * 0.63, { steps: 5 });
  await page.mouse.up();
  expect(await colors()).toEqual(["T", "CT"]);
  await page.locator(".saveScheme input").fill("Two sides");
  await page.locator(".saveBtn").click();
  if (browserName === "chromium") await accessibility(page);
  await page.reload();
  await page.locator(".strategyRow button").click();
  await page.locator(".openPlan").click();
  expect(await colors()).toEqual(["T", "CT"]);
});

test("keyboard-only tactics placement, drawing and erasing", async ({
  page,
  browserName,
}) => {
  await page.goto("/");
  await page.locator("nav .tacticOpen").press("Enter");
  const ink = page.locator(".inkCanvas");
  await page.locator(".paper .mapStage canvas").focus();
  await page.keyboard.press("Tab");
  await expect(ink).toBeFocused();
  await expect(page.locator(".cursorKeys")).toBeVisible();
  await ink.press("ArrowRight");
  await ink.press("9");
  await ink.press("Enter");
  const player = ink.locator('[data-kind="drawPlayer"]');
  await expect(player.locator("text")).toHaveText("9");
  await ink.press("Shift+ArrowRight");
  await ink.press("9");
  await ink.press("Space");
  await expect(player).toHaveCount(1);
  await expect(player.locator("g").first()).toHaveAttribute(
    "transform",
    /translate\(518[ ,]/,
  );
  await ink.press("Delete");
  await expect(player).toHaveCount(0);
  await ink.press("Control+z");
  await expect(player).toHaveCount(1);
  for (const tool of [
    "drawSmoke",
    "drawFire",
    "drawFlash",
    "drawHe",
    "drawArrow",
    "drawPen",
  ]) {
    await page.locator('[data-tool="' + tool + '"]').press("Enter");
    await ink.focus();
    await ink.press("Enter");
    if (tool === "drawArrow" || tool === "drawPen") {
      await ink.press("ArrowDown");
      await ink.press("Enter");
    }
    await expect(ink.locator('[data-kind="' + tool + '"]')).toHaveCount(1);
  }
  await ink.press("Enter");
  await ink.press("Escape");
  await expect(ink).toBeFocused();
  if (browserName === "chromium") await accessibility(page);
  await page.keyboard.press("Tab");
  await expect(page.locator(".cursorKeys")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(page.locator(".playbook")).toHaveCount(0);
});
