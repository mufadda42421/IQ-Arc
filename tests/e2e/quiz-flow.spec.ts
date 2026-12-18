import { expect, test, type Page } from "@playwright/test";

async function completeQuiz(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: /start the free test/i }).click();

  await expect(page.getByRole("radiogroup", { name: /question 1 of 2/i })).toBeVisible();
  await page.getByRole("radio", { name: "5", exact: true }).check();
  await page.getByRole("button", { name: /continue/i }).click();

  await expect(page.getByRole("radiogroup", { name: /question 2 of 2/i })).toBeVisible();
  await page.getByRole("radio", { name: "warm", exact: true }).check();
  await page.getByRole("button", { name: /see my result/i }).click();

  await expect(page.getByRole("heading", { name: "Your result", exact: true })).toBeVisible();
}

test("completes the free test and sees an instant result", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: /measure the shape of your reasoning/i }),
  ).toBeVisible();
  await completeQuiz(page);

  await expect(page.getByText("50 / 100", { exact: true })).toBeVisible();
  await expect(page.getByText("1 of 2 correct", { exact: true })).toBeVisible();
});

test("offers a name-yourself certificate with no email controls", async ({ page }) => {
  await completeQuiz(page);

  await expect(page.getByLabel(/name on certificate/i)).toBeVisible();
  await expect(page.getByRole("button", { name: /download certificate/i })).toBeVisible();
  await expect(page.getByLabel("Certificate preview")).toContainText("Your name");
  await expect(page.locator('input[type="email"]')).toHaveCount(0);
});

test("rejects a blank certificate name without starting a download", async ({ page }) => {
  await completeQuiz(page);

  const downloadPromise = page.waitForEvent("download", { timeout: 2500 });
  await page.getByRole("button", { name: /download certificate/i }).click();

  await expect(page.getByRole("alert")).toContainText(/enter the name you want printed/i);
  await expect(downloadPromise).rejects.toThrow(/Timeout/i);
});

test("downloads a certificate PNG named after the test taker", async ({ page }) => {
  await completeQuiz(page);
  await page.getByLabel(/name on certificate/i).fill("Ada Lovelace");

  await expect(page.getByLabel("Certificate preview")).toContainText("Ada Lovelace");

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /download certificate/i }).click();
  const download = await downloadPromise;

  expect(download.suggestedFilename()).toBe("IQ-Arc-Certificate-Ada-Lovelace.png");
  await expect(page.getByRole("status")).toContainText(
    "Downloaded IQ-Arc-Certificate-Ada-Lovelace.png",
  );
  await expect(page.getByText("50 / 100", { exact: true })).toBeVisible();
});
