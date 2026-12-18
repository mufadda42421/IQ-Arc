import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const baseUrl = process.env.VISUAL_BASE_URL ?? "http://127.0.0.1:8790";
const outputDirectory = "docs/screenshots";

const viewports = [
  { name: "mobile", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 900 },
];

function pageMetrics() {
  const allElements = [...document.querySelectorAll("*")];
  const backdropElements = allElements.filter((element) => {
    const style = getComputedStyle(element);
    return style.backdropFilter && style.backdropFilter !== "none";
  }).length;
  const clippedElements = allElements.filter((element) => {
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.right > window.innerWidth + 1;
  }).length;
  const headerRect = document.querySelector(".site-header")?.getBoundingClientRect();
  const pageSelectors = [".hero", ".proof-strip", ".method-section", ".site-footer"];
  const centeredSelectors = [...pageSelectors, ".quiz-shell", ".result-shell"];
  const misalignedContainers = headerRect
    ? centeredSelectors.flatMap((selector) =>
        [...document.querySelectorAll(selector)].flatMap((element) => {
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return [];
          const centerOffset = Math.abs(
            rect.left + rect.width / 2 - (headerRect.left + headerRect.width / 2),
          );
          const matchesPageWidth =
            !pageSelectors.includes(selector) ||
            (Math.abs(rect.left - headerRect.left) <= 1.5 &&
              Math.abs(rect.right - headerRect.right) <= 1.5);
          return centerOffset > 1.5 || !matchesPageWidth ? [selector] : [];
        }),
      )
    : ["header-missing"];

  return {
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    clippedElements,
    backdropElements,
    misalignedContainers,
  };
}

async function focusedElementInfo() {
  return document.activeElement
    ? {
        tag: document.activeElement.tagName,
        label:
          document.activeElement.getAttribute("aria-label") ??
          document.activeElement.textContent?.trim().slice(0, 40),
        outline: getComputedStyle(document.activeElement).outline,
        outlineOffset: getComputedStyle(document.activeElement).outlineOffset,
      }
    : null;
}

await mkdir(outputDirectory, { recursive: true });
const browser = await chromium.launch();
let failures = 0;

for (const viewport of viewports) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
  });
  const page = await context.newPage();
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("pageerror", (error) => consoleErrors.push(error.message));

  await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
  await page.screenshot({
    path: `${outputDirectory}/landing-${viewport.name}.png`,
    fullPage: true,
  });
  const landing = await page.evaluate(pageMetrics);

  // Keyboard traversal should move from the brand link to the primary CTA with a visible outline.
  await page.keyboard.press("Tab");
  const firstFocus = await page.evaluate(focusedElementInfo);
  await page.keyboard.press("Tab");
  const secondFocus = await page.evaluate(focusedElementInfo);
  const ctaKeyboardReachable = await page.evaluate(
    () => document.activeElement?.textContent?.includes("Start the free test") ?? false,
  );
  await page.screenshot({
    path: `${outputDirectory}/landing-focus-${viewport.name}.png`,
    fullPage: false,
  });

  await page.keyboard.press("Enter");
  await page.waitForSelector(".quiz-shell");
  await page.getByRole("radio").first().check();
  await page.screenshot({
    path: `${outputDirectory}/quiz-${viewport.name}.png`,
    fullPage: true,
  });
  const quiz = await page.evaluate(pageMetrics);

  const progressText = await page.locator(".quiz-progress-copy span").first().textContent();
  const totalQuestions = Number(progressText?.match(/of (\d+)/)?.[1] ?? 0);
  for (let questionNumber = 2; questionNumber <= totalQuestions; questionNumber += 1) {
    await page.locator(".quiz-actions .button-primary").click();
    await page.waitForFunction(
      (expected) =>
        document
          .querySelector(".quiz-progress-copy span")
          ?.textContent?.includes(`Question ${expected} of`) ?? false,
      questionNumber,
    );
    await page.getByRole("radio").first().check();
  }
  await page.locator(".quiz-actions .button-primary").click();
  await page.waitForSelector(".result-shell");
  await page.screenshot({
    path: `${outputDirectory}/result-${viewport.name}.png`,
    fullPage: true,
  });
  const result = await page.evaluate(pageMetrics);
  const resultState = await page.evaluate(() => ({
    score: document.querySelector(".metric-primary .metric-value")?.textContent?.trim(),
    estimatedIq: document.querySelector(".score-orbit__value")?.textContent?.trim(),
    iqRange: document.querySelector(".score-orbit__range")?.textContent?.trim(),
    domainRows: document.querySelectorAll(".domain-row").length,
    certificateNameInput: Boolean(document.querySelector("#certificate-name")),
    certificateDownloadButton: Boolean(
      document.querySelector('.certificate-panel button[type="submit"]'),
    ),
    certificatePreviewName:
      document.querySelector(".certificate-preview__name")?.textContent?.trim() ?? null,
    emailInputCount: document.querySelectorAll('input[type="email"]').length,
  }));

  await page.fill("#certificate-name", "Ada Lovelace");
  const certificateState = await page.evaluate(() => ({
    previewName: document.querySelector(".certificate-preview__name")?.textContent?.trim(),
    horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }));
  await page.screenshot({
    path: `${outputDirectory}/certificate-${viewport.name}.png`,
    fullPage: true,
  });

  const summary = {
    viewport: viewport.name,
    landing,
    quiz,
    result,
    resultState,
    certificateState,
    keyboard: { firstFocus, secondFocus, ctaKeyboardReachable },
    consoleErrors,
  };
  console.log(JSON.stringify(summary, null, 2));

  if (
    landing.horizontalOverflow ||
    quiz.horizontalOverflow ||
    result.horizontalOverflow ||
    landing.clippedElements > 0 ||
    quiz.clippedElements > 0 ||
    result.clippedElements > 0 ||
    landing.backdropElements > 0 ||
    quiz.backdropElements > 0 ||
    result.backdropElements > 0 ||
    landing.misalignedContainers.length > 0 ||
    quiz.misalignedContainers.length > 0 ||
    result.misalignedContainers.length > 0 ||
    !resultState.estimatedIq ||
    !/^95% range \d+–\d+$/.test(resultState.iqRange ?? "") ||
    !resultState.certificateNameInput ||
    !resultState.certificateDownloadButton ||
    resultState.certificatePreviewName !== "Your name" ||
    resultState.emailInputCount > 0 ||
    certificateState.previewName !== "Ada Lovelace" ||
    certificateState.horizontalOverflow ||
    !ctaKeyboardReachable ||
    consoleErrors.length > 0
  ) {
    failures += 1;
  }

  await context.close();
}

const reducedContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
});
const reducedPage = await reducedContext.newPage();
await reducedPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
const reducedMotion = await reducedPage.evaluate(() => {
  const dot = document.querySelector(".status-dot");
  const style = dot ? getComputedStyle(dot) : null;
  return {
    animationDuration: style?.animationDuration,
    animationIterationCount: style?.animationIterationCount,
    scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
  };
});
console.log(JSON.stringify({ reducedMotion }, null, 2));
const animationDurationMs = reducedMotion.animationDuration?.endsWith("ms")
  ? Number.parseFloat(reducedMotion.animationDuration)
  : reducedMotion.animationDuration?.endsWith("s")
    ? Number.parseFloat(reducedMotion.animationDuration) * 1000
    : Number.NaN;
if (
  animationDurationMs > 0.01 ||
  Number.isNaN(animationDurationMs) ||
  reducedMotion.animationIterationCount !== "1" ||
  reducedMotion.scrollBehavior !== "auto"
) {
  failures += 1;
}
await reducedContext.close();
await browser.close();

if (failures > 0) {
  console.error(`Visual QA failed with ${failures} failing viewport/check group(s).`);
  process.exit(1);
}
console.log("Visual QA checks passed.");
