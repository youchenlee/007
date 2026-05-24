import { cp, mkdir } from "node:fs/promises";

const files = ["index.html", "src", "assets"];
const outDir = "dist";

await mkdir(outDir, { recursive: true });

for (const file of files) {
  await cp(file, `${outDir}/${file}`, {
    force: true,
    recursive: true,
  });
}
