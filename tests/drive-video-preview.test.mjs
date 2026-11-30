import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const prototype = await readFile(new URL("../public/app/src/prototype.js", import.meta.url), "utf8");
const helperSource = prototype.match(/const drivePreviewUrlForVideo = raw => \{[\s\S]*?\n  \};/)?.[0];
assert.ok(helperSource, "Drive video preview normalizer is present");
const drivePreviewUrlForVideo = vm.runInNewContext(`(${helperSource.replace(/^const drivePreviewUrlForVideo = /, "").replace(/;$/, "")})`, { URL });

test("Drive viewer and sharing URLs are converted to embeddable preview URLs", () => {
  const fileId = "1V-MNQ25q1wLbDXwuQv30WxWk9hSmX-ou";
  assert.equal(
    drivePreviewUrlForVideo(`https://drive.google.com/file/d/${fileId}/view?usp=drive_link`),
    `https://drive.google.com/file/d/${fileId}/preview`,
  );
  assert.equal(
    drivePreviewUrlForVideo(`https://drive.google.com/open?id=${fileId}&usp=sharing`),
    `https://drive.google.com/file/d/${fileId}/preview`,
  );
  assert.equal(
    drivePreviewUrlForVideo(`https://drive.google.com/file/d/${fileId}/preview`),
    `https://drive.google.com/file/d/${fileId}/preview`,
  );
  assert.equal(drivePreviewUrlForVideo("https://example.com/file/d/not-a-drive-video/view"), "");
});

test("learner, academic preview, and teacher playback use the Drive URL normalizer", () => {
  assert.match(prototype, /taskSourceVideoEmbed\(task\.video,'Video câu hỏi'\)/);
  assert.match(prototype, /drivePreviewUrlForVideo\(url\)/);
  assert.match(prototype, /const speakingVideoEmbed = \(url,title\) =>/);
});
