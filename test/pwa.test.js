import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(
  readFileSync("public/manifest.webmanifest", "utf8"),
);

test("the manifest requests fullscreen at the dashboard root", () => {
  assert.equal(manifest.display, "fullscreen");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.scope, "/");
  const html = readFileSync("index.html", "utf8");
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /black-translucent/);
  assert.match(html, /rel="manifest" href="\/manifest.webmanifest"/);
  assert.match(
    html,
    /rel="apple-touch-icon"[^>]+href="\/apple-touch-icon.png"/,
  );
});

test("install icons are PNGs and have their advertised dimensions", () => {
  const sizes = manifest.icons
    .filter((icon) => !icon.purpose || icon.purpose === "any")
    .map((icon) => icon.sizes);
  assert.ok(sizes.includes("192x192") && sizes.includes("512x512"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const { src, sizes } of [
    ...manifest.icons,
    { src: "/apple-touch-icon.png", sizes: "180x180" },
  ]) {
    const png = readFileSync("public" + src);
    assert.equal(png.toString("ascii", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16) + "x" + png.readUInt32BE(20), sizes);
  }
});
