// Run after the web build. A single HTML file can be opened from a local drive.
import { build } from "esbuild";
import { readFile, writeFile, mkdir } from "node:fs/promises";

const assets = { "/work.js": await readFile("dist/work.js", "utf8") };
for (const path of ["/mark.svg", "/assets/python.svg", "/assets/c.svg", "/assets/cpp.svg", "/assets/java.svg"]) {
  assets[path] = "data:image/svg+xml;base64," + (await readFile("dist" + path)).toString("base64");
}
const { outputFiles } = await build({
  entryPoints: ["src/app.jsx"],
  bundle: true,
  minify: true,
  write: false,
  outdir: "desktop",
  target: "es2022",
  legalComments: "eof",
  loader: { ".woff2": "dataurl" },
  define: { PARSEFORM_ASSETS: JSON.stringify(assets) },
});
const css = outputFiles.find((f) => f.path.endsWith(".css")).text;
const js = outputFiles.find((f) => f.path.endsWith(".js")).text;
const licenses = await readFile("dist/licenses.txt", "utf8");
if (/<\/style/i.test(css) || /<\/script/i.test(js)) {
  throw new Error("Cannot safely embed this build inside HTML.");
}
const template = await readFile("public/index.html", "utf8");
const html = template
  .replace('href="/mark.svg"', () => 'href="' + assets["/mark.svg"] + '"')
  .replace('<link rel="stylesheet" href="/app.css" />', () => "<style>" + css + "</style>")
  .replace('<script defer src="/app.js"></script>', "")
  .replace("</body>", () =>
    '<script type="application/json" id="licenses">' +
    JSON.stringify(licenses).replaceAll("<", "\\u003c") +
    "</script>\n<script>" + js + "</script>\n</body>"
  );
if (/<(?:script|link) [^>]*(?:src|href)="\//.test(html) || !html.includes(js) || !html.includes(css)) {
  throw new Error("The desktop file has unresolved dependencies.");
}
await mkdir("desktop", { recursive: true });
await writeFile("desktop/Parseform.html", html);
