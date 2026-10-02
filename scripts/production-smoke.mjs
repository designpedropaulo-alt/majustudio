const base = "https://majustudio.designpedropaulo.workers.dev";
const clientId = process.env.CF_ACCESS_CLIENT_ID?.trim();
const clientSecret = process.env.CF_ACCESS_CLIENT_SECRET?.trim();

function fail(message) {
  console.error(`::error::${message}`);
  process.exit(1);
}

if (!clientId || !clientSecret) fail("Cloudflare Access service-token secrets are missing");

const headers = {
  "CF-Access-Client-Id": clientId,
  "CF-Access-Client-Secret": clientSecret,
};

async function expectOk(path, label) {
  const response = await fetch(`${base}${path}`, { headers, redirect: "manual" });
  if (response.status !== 200) fail(`${label} smoke failed with HTTP ${response.status}`);
  return response;
}

await expectOk("/", "Studio root");
await expectOk("/canvas-v42-preview.html", "Canvas v42");
await expectOk("/api/health", "Health");

const response = await expectOk("/api/generation-readiness", "Generation readiness");
const readiness = await response.json();

if (readiness.provider !== "poyo") fail("Unexpected generation provider");
if (readiness.credentialConfigured !== true) fail("PoYo credential is not configured in production");
if (readiness.image?.ready !== true) fail("Paid image generation is not ready in production");
if (readiness.video?.ready !== true) fail("Paid video generation is not ready in production");

const imageModels = readiness.image?.models ?? [];
const videoModels = readiness.video?.imageToVideoModels ?? [];
for (const model of ["gpt-image-2.5-flare", "gpt-image-2.5-sunburst"]) {
  if (!imageModels.includes(model)) fail(`Expected image model missing: ${model}`);
}
if (readiness.video?.motionControlModel !== "kling-3.0-motion-control") fail("Motion Control model is not active");
for (const model of ["kling-3.0-turbo/standard", "kling-3.0-turbo/pro", "seedance-2.5"]) {
  if (!videoModels.includes(model)) fail(`Expected image-to-video model missing: ${model}`);
}

console.log("PASS: authenticated Studio, Canvas v42 and paid generation providers are ready");
console.log(`Image models: ${imageModels.join(", ")}`);
console.log(`Motion model: ${readiness.video.motionControlModel}`);
console.log(`Image-to-video models: ${videoModels.join(", ")}`);
