// Keeps the web on ONE theme: brand colours live only in theme.css.
// If this fails, use a variable from public/app/theme.css instead of a hex code.
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const appRoot = new URL("../public/app/", import.meta.url);
const BRAND = ["#ff4b0b", "#14213d", "#064b9b", "#c2410c", "#17213a", "#fbf6ec", "#e5d6bb", "#fff0e8"];

test("theme.css is loaded first and theme-components.css last", async () => {
  const order = (await readFile(new URL("css-order.txt", appRoot), "utf8")).split(/\s+/).filter(Boolean);
  assert.equal(order[0], "theme.css");
  assert.equal(order.at(-1), "theme-components.css");
});

test("no stylesheet except theme.css hard-codes a brand colour", async () => {
  const order = (await readFile(new URL("css-order.txt", appRoot), "utf8")).split(/\s+/).filter(Boolean);
  const offenders = [];
  for (const file of order) {
    if (file === "theme.css") continue;
    const lines = (await readFile(new URL(file, appRoot), "utf8")).split("\n");
    lines.forEach((line, index) => {
      if (/initial-value/.test(line)) return; // @property needs a literal
      for (const hex of BRAND) {
        if (new RegExp(hex + "(?![0-9a-f])", "i").test(line)) offenders.push(`${file}:${index + 1} ${hex}`);
      }
    });
  }
  assert.deepEqual(offenders, []);
});
