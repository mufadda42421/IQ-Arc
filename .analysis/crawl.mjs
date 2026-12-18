import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const outputDir = path.resolve(".analysis", "myiqtested-app");
const seen = new Set();
const queue = ["https://www.myiqtested.com/"];
const downloaded = [];

function isJavaScript(url) {
  return url.pathname.endsWith(".js");
}

function extractAssetUrls(text, baseUrl) {
  const found = new Set();
  const absolutePattern = /https:\/\/assets\.myiqtested\.com\/_astro\/[A-Za-z0-9_.\-/]+\.js(?:\?[^"'`\s)]*)?/g;
  for (const match of text.matchAll(absolutePattern)) {
    found.add(new URL(match[0]).href);
  }

  const relativePattern = /(?:from\s*|import\s*\(|import\s*)["']([^"']+\.js(?:\?[^"'`\s)]*)?)["']/g;
  for (const match of text.matchAll(relativePattern)) {
    try {
      found.add(new URL(match[1], baseUrl).href);
    } catch {
      // Ignore malformed module references.
    }
  }
  return found;
}

async function main() {
  await mkdir(outputDir, { recursive: true });

  while (queue.length > 0) {
    const url = queue.shift();
    if (!url || seen.has(url)) continue;
    seen.add(url);

    let response;
    try {
      response = await fetch(url, {
        redirect: "follow",
        headers: { "user-agent": "Mozilla/5.0 REA compatibility analysis" },
      });
    } catch (error) {
      console.error(`fetch failed: ${url}: ${error.message}`);
      continue;
    }

    if (!response.ok) {
      console.error(`fetch failed: ${response.status} ${url}`);
      continue;
    }

    const body = await response.text();
    const parsed = new URL(url);
    if (parsed.hostname === "www.myiqtested.com" && parsed.pathname === "/") {
      await writeFile(path.join(outputDir, "index.html"), body);
      for (const assetUrl of extractAssetUrls(body, url)) queue.push(assetUrl);
      continue;
    }

    if (!isJavaScript(parsed)) continue;

    const fileName = path.basename(parsed.pathname);
    await writeFile(path.join(outputDir, fileName), body);
    downloaded.push({ url, fileName, bytes: Buffer.byteLength(body) });

    for (const assetUrl of extractAssetUrls(body, url)) queue.push(assetUrl);
  }

  await writeFile(
    path.join(outputDir, "download-manifest.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), downloaded }, null, 2),
  );

  console.log(JSON.stringify({ downloaded: downloaded.length, files: downloaded.map((item) => item.fileName) }, null, 2));
}

await main();
