import { expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

export async function accessibility(page: Page) {
  // Sample the open state, not an intermediate fade or colour transition.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === "running" &&
            Number.isFinite(a.effect?.getComputedTiming().endTime),
        )
        .map((a) => a.finished),
    );
  });
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(
    violations.map((v) => [
      v.id,
      v.nodes.slice(0, 2).map((n) => [n.target, n.failureSummary]),
    ]),
  ).toEqual([]);
}
