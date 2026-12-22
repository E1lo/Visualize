#!/usr/bin/env node
// Builds one offline HTML file: node examples/skoda-octavia/build.mjs [--out page.html]
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const { buildSync } = createRequire(new URL("../../package.json", import.meta.url))("esbuild");
const HERE = dirname(fileURLToPath(import.meta.url)), at = process.argv.indexOf("--out");
const out = at > 0 ? process.argv[at + 1] : join(HERE, "..", "..", "dist", "skoda-octavia.html");
const js = buildSync({ entryPoints: [join(HERE, "app.mjs")], bundle: true, write: false, format: "iife", platform: "browser", target: ["es2022"], minify: true, legalComments: "none", charset: "utf8" }).outputFiles[0].text;
const html = readFileSync(join(HERE, "page.html"), "utf8").replace("/*BUNDLE*/", () => js.replace(/<\/script/gi, "<\\/script"));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(out, `${Math.round(html.length / 1024)} KB`);
