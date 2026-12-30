import { spawn } from "node:child_process";
const model = "qwen3:4b-instruct-2507-q4_K_M";
const api = "http://127.0.0.1:11434/api/";
async function ready() {
  try {
    return (await fetch(api + "tags", { signal: AbortSignal.timeout(2000) }))
      .ok;
  } catch {
    return false;
  }
}
if (!(await ready())) {
  const p = spawn("ollama", ["serve"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  let failed = false;
  p.on("error", () => {
    failed = true;
  });
  p.unref();
  for (let i = 0; i < 16 && !failed && !(await ready()); i++)
    await new Promise((r) => setTimeout(r, 500));
  if (!(await ready())) {
    console.error(
      "Install the Ollama desktop app from https://ollama.com/download and open it. Run npm run setup:ai again.",
    );
    process.exit(1);
  }
}
const { models } = await (await fetch(api + "tags")).json();
if (!models.some((x) => x.name === model)) {
  console.log("Downloading the local model once (around 2.5 GB)…");
  const child = spawn("ollama", ["pull", model], { stdio: "inherit" });
  const code = await new Promise((resolve) => {
    child.on("error", () => resolve(1));
    child.on("exit", resolve);
  });
  if (code !== 0) {
    console.error(
      "Model install failed. Check the Ollama command and connection.",
    );
    process.exit(1);
  }
}
console.log("Warming up the model…");
const res = await fetch(api + "chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    model,
    messages: [],
    stream: false,
    keep_alive: "10m",
    options: { num_ctx: 4096 },
  }),
});
if (!res.ok) {
  console.error("Ollama could not load the model. Check available memory.");
  process.exit(1);
}
console.log("Local AI ready. Start GRAMIN with npm run dev.");
