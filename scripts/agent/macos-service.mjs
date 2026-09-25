#!/usr/bin/env node
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_DIR = path.resolve(SCRIPT_DIR, "../..");
const BOOT_PATH = path.join(SCRIPT_DIR, "boot.mjs");
const LABEL = "com.majustudio.boot";
const UID = typeof process.getuid === "function" ? process.getuid() : null;
const DOMAIN = UID == null ? "gui/$(id -u)" : `gui/${UID}`;
const STATE_DIR = path.join(os.homedir(), ".majustudio");
const LOG_DIR = path.join(STATE_DIR, "logs");
const PLIST_DIR = path.join(os.homedir(), "Library", "LaunchAgents");
const PLIST_PATH = path.join(PLIST_DIR, `${LABEL}.plist`);

function xml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function launchctl(args, { allowFailure = false } = {}) {
  const result = spawnSync("launchctl", args, { encoding: "utf8" });
  if (!allowFailure && result.status !== 0) {
    throw new Error((result.stderr || result.stdout || `launchctl ${args.join(" ")} falhou`).trim());
  }
  return result;
}

function plist() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${LABEL}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(process.execPath)}</string>
    <string>${xml(BOOT_PATH)}</string>
  </array>
  <key>WorkingDirectory</key>
  <string>${xml(REPO_DIR)}</string>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <true/>
  <key>ProcessType</key>
  <string>Background</string>
  <key>StandardOutPath</key>
  <string>${xml(path.join(LOG_DIR, "boot.out.log"))}</string>
  <key>StandardErrorPath</key>
  <string>${xml(path.join(LOG_DIR, "boot.err.log"))}</string>
</dict>
</plist>
`;
}

function install() {
  if (!existsSync(BOOT_PATH)) throw new Error(`Boot ausente: ${BOOT_PATH}`);
  mkdirSync(PLIST_DIR, { recursive: true });
  mkdirSync(LOG_DIR, { recursive: true });
  writeFileSync(PLIST_PATH, plist());

  launchctl(["bootout", DOMAIN, PLIST_PATH], { allowFailure: true });
  launchctl(["bootstrap", DOMAIN, PLIST_PATH]);
  launchctl(["enable", `${DOMAIN}/${LABEL}`], { allowFailure: true });
  launchctl(["kickstart", "-k", `${DOMAIN}/${LABEL}`]);

  console.log("MAJU Boot instalado e iniciado.");
  console.log(`LaunchAgent: ${PLIST_PATH}`);
  console.log(`Logs: ${LOG_DIR}`);
}

function uninstall() {
  launchctl(["bootout", DOMAIN, PLIST_PATH], { allowFailure: true });
  if (existsSync(PLIST_PATH)) unlinkSync(PLIST_PATH);
  console.log("MAJU Boot removido do início automático do macOS.");
}

const command = process.argv[2];
if (command === "install") install();
else if (command === "uninstall") uninstall();
else {
  console.error("Uso: node scripts/agent/macos-service.mjs install|uninstall");
  process.exit(1);
}
