#!/usr/bin/env node
import { existsSync, mkdirSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const DEFAULT_CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PROJECT_URL = "https://chatgpt.com/g/g-p-6ab6e8b686788191b485039067a403aa/project";
const PROFILE_DIR = path.join(os.homedir(), "Library", "Application Support", "MAJUSTUDIO", "ChromeAgent");
const bin = String(process.env.MAJUSTUDIO_CHROME_BIN || DEFAULT_CHROME_BIN).trim() || DEFAULT_CHROME_BIN;

if (!existsSync(bin)) throw new Error(`Google Chrome não encontrado em ${bin}`);
mkdirSync(PROFILE_DIR, { recursive: true });

spawnSync("pkill", ["-f", "MAJUSTUDIO/ChromeAgent"], { stdio: "ignore" });

const child = spawn(bin, [
  `--user-data-dir=${PROFILE_DIR}`,
  "--profile-directory=Default",
  "--no-first-run",
  "--no-default-browser-check",
  PROJECT_URL,
], { detached: true, stdio: "ignore" });
child.unref();

console.log("MAJUSTUDIO · Login do navegador invisível");
console.log("1. Entre no ChatGPT nessa janela do Chrome, se for solicitado.");
console.log("2. Confirme que o projeto MAJUSTUDIO abriu e que o campo de mensagem aparece.");
console.log("3. Feche essa janela do Chrome. O login ficará salvo somente no perfil local do Agent.");
