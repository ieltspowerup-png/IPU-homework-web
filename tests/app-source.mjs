// Mã nguồn màn hình dùng chung và màn hình Giáo viên, cho các test đọc thẳng mã nguồn.
// teacher.js được tách nguyên văn khỏi prototype.js; bỏ tiền tố `app.` để test khớp như trước khi tách.
import { readFile } from "node:fs/promises";

const read = name => readFile(new URL(`../public/app/src/${name}`, import.meta.url), "utf8");

export async function readAppSource() {
  const [prototype, teacher] = await Promise.all([read("prototype.js"), read("teacher.js")]);
  return `${prototype}\n${teacher.replace(/(\w+):app\.\1\b/g, "$1").replace(/\bapp\./g, "")}`;
}
