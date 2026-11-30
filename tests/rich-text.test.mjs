import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../public/app/operations.css", import.meta.url), "utf8");

test("all dynamically generated font and size selectors are removed from toolbars", () => {
  assert.match(
    prototype,
    /querySelectorAll\('\[data-author-font\],\[data-marking-font\],\[data-document-font\],\[data-author-size\],\[data-marking-size\],\[data-document-size\]'\)/,
  );
  assert.match(prototype, /control\.remove\(\)/);
  assert.match(prototype, /label\.remove\(\)/);
  assert.doesNotMatch(prototype, /normalizeRichTextFontSize|richTextSizeOptions/);
});

test("student writing and teacher comments retain their fixed contrasting fonts", () => {
  assert.match(styles, /#essay[^{}]*,\s*#document-editor/);
  assert.match(styles, /font-family:\s*Georgia,[^;]*!important/i);
  assert.match(styles, /\.inline-comment[^{}]*\{[^{}]*font-family:\s*Arial,[^;]*!important/i);
  assert.match(prototype, /teacherFeedbackStyle\s*=\s*\{font:'Arial'/);
});
