import { build } from "esbuild";
import { cp, mkdir, rm, copyFile, writeFile, readFile } from "node:fs/promises";
await rm("dist", { recursive: true, force: true });
await cp("public", "dist", { recursive: true });
await mkdir("dist/assets", { recursive: true });
const common = { bundle: true, minify: true, legalComments: "eof", target: "es2022" };
await build({
  ...common,
  entryPoints: ["src/app.jsx", "src/work.js"],
  outdir: "dist",
  loader: { ".woff2": "file" },
  assetNames: "assets/[name]",
});
await build({
  ...common,
  entryPoints: ["compiler/index.js"],
  globalName: "Parseform",
  format: "iife",
  outfile: "dist/compiler.bundle.js",
});
for (const [file, folder] of Object.entries({
  python: "python",
  java: "java",
  cpp: "cplusplus",
  c: "c",
})) {
  await copyFile(
    "node_modules/devicon/icons/" + folder + "/" + folder + "-original.svg",
    "dist/assets/" + file + ".svg",
  );
}
let notice = "";
for (const pkg of [
  "@fontsource-variable/inter",
  "@fontsource/jetbrains-mono",
  "devicon",
  "lucide-react",
  "prismjs",
  "react",
  "react-dom",
  "scheduler",
]) {
  for (const file of ["LICENSE", "LICENSE.md", "LICENSE.txt", "LICENSE-MIT"]) {
    try {
      const t = await readFile("node_modules/" + pkg + "/" + file, "utf8");
      notice += pkg + "\n" + t + "\n\n";
      break;
    } catch {}
  }
}
await writeFile("dist/licenses.txt", notice);

await import("./desktop.mjs");
