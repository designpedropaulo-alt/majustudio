import fs from "node:fs";
import { execFileSync } from "node:child_process";

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

const wrangler = fs.readFileSync("wrangler.toml", "utf8");
const imageConfig = fs.readFileSync("src/shared/image-generation-config.ts", "utf8");
const animationConfig = fs.readFileSync("src/shared/image-animation-config.ts", "utf8");
const videoConfig = fs.readFileSync("src/shared/video-generation-config.ts", "utf8");

if (!/ENABLE_PAID_IMAGE_PROVIDER\s*=\s*"true"/.test(wrangler)) fail("Paid image provider gate is not enabled");
if (!/ENABLE_PAID_VIDEO_PROVIDER\s*=\s*"true"/.test(wrangler)) fail("Paid video provider gate is not enabled");

let secretList;
try {
  const raw = execFileSync("npx", ["wrangler", "secret", "list", "--format", "json"], {
    encoding: "utf8",
    env: process.env,
    stdio: ["ignore", "pipe", "inherit"],
  });
  secretList = JSON.parse(raw);
} catch (error) {
  fail(`Unable to inspect production Worker secrets: ${error instanceof Error ? error.message : String(error)}`);
}

const secretNames = new Set((Array.isArray(secretList) ? secretList : []).map((entry) => entry?.name).filter(Boolean));
if (!secretNames.has("POYO_API_KEY")) fail("POYO_API_KEY is not configured on the production Worker");

for (const model of ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst", "nano-banana-pro", "flux-2-pro"]) {
  if (!imageConfig.includes(model)) fail(`Expected image model missing from runtime config: ${model}`);
}
for (const model of ["kling-3.0-turbo/standard", "kling-3.0-turbo/pro", "seedance-2.5"]) {
  if (!animationConfig.includes(model)) fail(`Expected image-to-video model missing from runtime config: ${model}`);
}
if (!videoConfig.includes("kling-3.0-motion-control")) fail("Motion Control model is missing from runtime config");

console.log("PASS: production generation configuration is ready");
console.log("Paid image provider: enabled + production credential present");
console.log("Paid video provider: enabled + production credential present");
console.log("Image models: gpt-image-2.5-flare, gpt-image-2.5-sunburst, nano-banana-pro, flux-2-pro");
console.log("Motion model: kling-3.0-motion-control");
console.log("Image-to-video: Kling 3.0 Turbo + Seedance models configured");
