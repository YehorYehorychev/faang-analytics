import { expect, type Locator } from "@playwright/test";

export async function cancelFilePicker(button: Locator, accept: string) {
  const [picker] = await Promise.all([
    button.page().waitForEvent("filechooser"),
    button.click(),
  ]);
  const input = picker.element();
  expect(await input.getAttribute("accept")).toBe(accept);
  // setFiles([]) fires input/change. Cancel instead bubbles from the file input.
  await input.dispatchEvent("cancel", { bubbles: true, cancelable: false });
  await expect(button).toBeVisible();
}
