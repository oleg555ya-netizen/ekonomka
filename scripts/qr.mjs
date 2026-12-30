import { execSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, ".artifacts");
const outFile = path.join(outDir, "latest-qr.png");
const desktopFile = path.join(os.homedir(), "Desktop", "ekonomka-qr.png");
const qrOptions = {
  errorCorrectionLevel: "H",
  margin: 4,
  scale: 16,
  color: { dark: "#000000", light: "#ffffff" },
};

function lanAddress() {
  for (const list of Object.values(os.networkInterfaces())) {
    for (const entry of list ?? []) {
      const v4 = entry.family === "IPv4" || entry.family === 4;
      if (v4 && !entry.internal) return entry.address;
    }
  }
  return null;
}

function revision() {
  try {
    return execSync("git rev-parse --short HEAD", { cwd: root, encoding: "utf8" }).trim();
  } catch {
    return "unknown";
  }
}

async function answers(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url, { signal: controller.signal });
    return response.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function previewUrl() {
  const given = process.env.EKONOMKA_PREVIEW_URL?.trim();
  if (given) {
    if (!(await answers(given))) {
      throw new Error(`Preview URL did not answer: ${given}`);
    }
    return given.endsWith("/") ? given : `${given}/`;
  }
  const local = "http://127.0.0.1:8080/";
  if (!(await answers(local))) {
    throw new Error("No preview is answering on http://127.0.0.1:8080/. Start the app before generating a QR.");
  }
  if (process.env.GITHUB_ACTIONS === "true") return local;
  const lan = lanAddress();
  if (!lan) return local;
  const phone = `http://${lan}:8080/`;
  return (await answers(phone)) ? phone : local;
}

const url = await previewUrl();
const rev = revision();
await mkdir(outDir, { recursive: true });
await QRCode.toFile(outFile, url, qrOptions);
if (process.env.GITHUB_ACTIONS !== "true") {
  await QRCode.toFile(desktopFile, url, qrOptions);
}
const ascii = await QRCode.toString(url, { type: "terminal", errorCorrectionLevel: "H", margin: 2 });
const note = [`preview ${url}`, `revision ${rev}`, `png ${outFile}`, ""].join("\n");
await writeFile(path.join(outDir, "latest-qr.txt"), `${note}${url}\n`, "utf8");
process.stdout.write(`${note}${ascii}\n`);
