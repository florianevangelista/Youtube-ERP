#!/usr/bin/env node
// One-click local launcher: installs dependencies, starts the local Supabase
// (Docker), applies migrations, writes .env.local, creates the local account,
// builds the app when the sources changed, starts the app and the worker, and
// opens the browser. Safe to run again: every step is idempotent.
// Usage: double-click Demarrer-le-studio.(bat|command|sh), or `npm run launch`.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, copyFileSync, readdirSync, statSync, mkdirSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(ROOT);

const IS_WIN = process.platform === "win32";
const IS_MAC = process.platform === "darwin";
const PORT = Number(process.env.STUDIO_PORT || 3000);
const APP_URL = `http://localhost:${PORT}`;
const ENV_FILE = path.join(ROOT, ".env.local");
const LOCAL_EMAIL = "moi@studio.local";
// Services the app does not use; vector also fails on some Docker Desktop setups.
const SUPABASE_EXCLUDE = "edge-runtime,logflare,vector";

const c = {
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  dim: (s) => `\x1b[2m${s}\x1b[0m`,
};
let stepNo = 0;
const step = (msg) => console.log(`\n${c.bold(`[${++stepNo}]`)} ${msg}`);
const info = (msg) => console.log(`    ${msg}`);

class LaunchError extends Error {
  constructor(message, help, url) {
    super(message);
    this.help = help;
    this.url = url;
  }
}

/** Runs a command, streaming its output. Resolves with the exit code. */
function run(cmd, args, { quiet = false, env } = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
      shell: IS_WIN,
      env: { ...process.env, ...env },
    });
    let out = "";
    child.stdout?.on("data", (d) => (out += d));
    child.stderr?.on("data", (d) => (out += d));
    child.on("error", () => resolve({ code: 127, out }));
    child.on("close", (code) => resolve({ code: code ?? 1, out }));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function openBrowser(url) {
  const [cmd, args] = IS_WIN ? ["cmd", ["/c", "start", "", url]] : IS_MAC ? ["open", [url]] : ["xdg-open", [url]];
  detached(cmd, args); // the link is printed anyway if no browser opens
}

/** Starts a program in the background, ignoring any failure to launch it. */
function detached(cmd, args = []) {
  try {
    const child = spawn(cmd, args, { stdio: "ignore", detached: true });
    child.on("error", () => {});
    child.unref();
  } catch {
    // ignored
  }
}

/* ------------------------------------------------------------------ */
/* Steps                                                              */
/* ------------------------------------------------------------------ */

function checkNode() {
  const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 20 || (major === 20 && minor < 12)) {
    throw new LaunchError(
      `Node.js ${process.versions.node} est trop ancien (20.12 minimum).`,
      "Installe la version LTS de Node.js puis relance.",
      "https://nodejs.org/fr/download",
    );
  }
}

async function installDependencies() {
  const marker = path.join(ROOT, "node_modules", ".package-lock.json");
  const lock = path.join(ROOT, "package-lock.json");
  if (existsSync(marker) && statSync(marker).mtimeMs >= statSync(lock).mtimeMs) {
    info(c.dim("Dépendances déjà installées."));
    return;
  }
  info("Installation des dépendances (quelques minutes la première fois)…");
  const { code } = await run("npm", ["install", "--no-audit", "--no-fund"]);
  if (code !== 0) throw new LaunchError("L'installation des dépendances a échoué.", "Vérifie ta connexion Internet puis relance.");
}

async function dockerReady() {
  return (await run("docker", ["info"], { quiet: true })).code === 0;
}

async function ensureDocker() {
  if (await dockerReady()) {
    info(c.dim("Docker est démarré."));
    return;
  }
  const hasCli = (await run("docker", ["--version"], { quiet: true })).code === 0;
  const desktopWin = path.join(process.env.ProgramFiles || "C:\\Program Files", "Docker", "Docker", "Docker Desktop.exe");
  if (!hasCli && !(IS_WIN && existsSync(desktopWin)) && !(IS_MAC && existsSync("/Applications/Docker.app"))) {
    throw new LaunchError(
      "Docker Desktop n'est pas installé.",
      "Installe Docker Desktop (gratuit), lance-le une première fois, puis relance ce fichier.",
      "https://www.docker.com/products/docker-desktop/",
    );
  }
  info("Démarrage de Docker Desktop…");
  if (IS_MAC) detached("open", ["-a", "Docker"]);
  else if (IS_WIN && existsSync(desktopWin)) detached(desktopWin);
  for (let i = 0; i < 90; i++) {
    await sleep(2000);
    if (await dockerReady()) {
      info("Docker est démarré.");
      return;
    }
  }
  throw new LaunchError("Docker ne répond pas.", "Ouvre Docker Desktop, attends qu'il indique « Running », puis relance.");
}

async function supabaseStatus() {
  const { code, out } = await run("npx", ["supabase", "status", "-o", "env"], { quiet: true });
  if (code !== 0) return null;
  const vars = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) vars[m[1]] = m[2];
  }
  return vars.API_URL && vars.ANON_KEY && vars.SERVICE_ROLE_KEY ? vars : null;
}

/** Polls `supabase status` until the containers answer (they may still be booting after Docker restarted). */
async function waitForSupabase(seconds) {
  for (let waited = 0; waited < seconds; waited += 5) {
    const status = await supabaseStatus();
    if (status) return status;
    await sleep(5000);
  }
  return null;
}

async function supabaseContainersExist() {
  const { code, out } = await run("docker", ["ps", "-a", "--filter", "name=supabase_db_", "--format", "{{.Names}} {{.Status}}"], { quiet: true });
  return code === 0 && /supabase_db_studio-multi-marques Up/.test(out);
}

async function startSupabase() {
  let status = await supabaseStatus();
  if (!status && (await supabaseContainersExist())) {
    info("La base de données est en train de démarrer, attente…");
    status = await waitForSupabase(180);
  }
  if (!status) {
    info("Démarrage de la base de données (la première fois, Docker télécharge environ 2 Go)…");
    const { code } = await run("npx", ["supabase", "start", "-x", SUPABASE_EXCLUDE]);
    // A failed start can still leave containers booting: give them time before giving up.
    status = await waitForSupabase(code === 0 ? 30 : 120);
    if (!status) {
      throw new LaunchError(
        "La base de données locale n'a pas pu démarrer.",
        "Vérifie que Docker Desktop est lancé et qu'aucun autre projet Supabase n'occupe les ports 54321-54324, puis relance.",
      );
    }
  } else {
    info(c.dim("Base de données déjà démarrée."));
  }
  info("Application des migrations…");
  const { code, out } = await run("npx", ["supabase", "migration", "up", "--local"], { quiet: true });
  if (code !== 0) {
    console.error(out);
    throw new LaunchError("Les migrations n'ont pas pu être appliquées.", "Le détail est affiché ci-dessus.");
  }
  return status;
}

/* .env.local editing: keeps the user's other lines untouched. */
function readEnvFile() {
  if (!existsSync(ENV_FILE)) {
    if (existsSync(path.join(ROOT, ".env.example"))) copyFileSync(path.join(ROOT, ".env.example"), ENV_FILE);
    else writeFileSync(ENV_FILE, "");
  }
  return readFileSync(ENV_FILE, "utf8");
}

function envValue(text, key) {
  const m = text.match(new RegExp(`^${key}=(.*)$`, "m"));
  return m ? m[1].trim().replace(/^"(.*)"$/, "$1") : "";
}

function setEnv(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, "m");
  return re.test(text) ? text.replace(re, () => line) : `${text.replace(/\n*$/, "\n")}${line}\n`;
}

function isLocal(url) {
  try {
    return ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}

function configureEnv(status) {
  let text = readEnvFile();
  const currentUrl = envValue(text, "NEXT_PUBLIC_SUPABASE_URL");
  if (!currentUrl || isLocal(currentUrl)) {
    text = setEnv(text, "NEXT_PUBLIC_SUPABASE_URL", status.API_URL);
    text = setEnv(text, "NEXT_PUBLIC_SUPABASE_ANON_KEY", status.ANON_KEY);
    text = setEnv(text, "SUPABASE_SERVICE_ROLE_KEY", status.SERVICE_ROLE_KEY);
  } else {
    throw new LaunchError(
      `.env.local pointe vers une base distante (${currentUrl}).`,
      "Le lanceur ne fonctionne qu'avec la base locale : vide NEXT_PUBLIC_SUPABASE_URL dans .env.local pour l'utiliser.",
    );
  }
  if (!envValue(text, "APP_URL")) text = setEnv(text, "APP_URL", APP_URL);
  if (!envValue(text, "TOKEN_ENCRYPTION_KEY")) text = setEnv(text, "TOKEN_ENCRYPTION_KEY", randomBytes(32).toString("base64"));
  if (!envValue(text, "CRON_SECRET")) text = setEnv(text, "CRON_SECRET", randomBytes(32).toString("hex"));
  if (!envValue(text, "LOCAL_LOGIN_EMAIL")) text = setEnv(text, "LOCAL_LOGIN_EMAIL", LOCAL_EMAIL);
  if (!envValue(text, "LOCAL_LOGIN_PASSWORD")) text = setEnv(text, "LOCAL_LOGIN_PASSWORD", randomBytes(12).toString("base64url"));
  writeFileSync(ENV_FILE, text);
  for (const key of text.match(/^[A-Z0-9_]+(?==)/gm) ?? []) {
    const v = envValue(text, key);
    if (v) process.env[key] = v;
  }
  const missing = ["ANTHROPIC_API_KEY", "VOYAGE_API_KEY", "GOOGLE_CLIENT_ID"].filter((k) => !envValue(text, k));
  if (missing.length) info(c.dim(`Clés d'API non renseignées (${missing.join(", ")}) : les fonctions concernées restent désactivées.`));
}

async function ensureLocalAccount() {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const email = process.env.LOCAL_LOGIN_EMAIL;
  const password = process.env.LOCAL_LOGIN_PASSWORD;
  for (let attempt = 0; attempt < 10; attempt++) {
    const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (!error) {
      info(`Compte local créé : ${email}`);
      return;
    }
    if (/already|registered|exists/i.test(error.message)) {
      info(c.dim(`Compte local : ${email}`));
      return;
    }
    await sleep(2000); // auth service still starting
  }
  throw new LaunchError("Le compte local n'a pas pu être créé.", "Relance ce fichier dans une minute.");
}

/** Fingerprint of everything that ends up in the production build. */
function buildStamp() {
  const hash = createHash("sha256");
  const walk = (p) => {
    if (!existsSync(p)) return;
    const st = statSync(p);
    if (st.isDirectory()) {
      for (const name of readdirSync(p).sort()) walk(path.join(p, name));
    } else {
      hash.update(`${path.relative(ROOT, p)}:${st.size}:${st.mtimeMs}\n`);
    }
  };
  for (const p of ["app", "components", "core", "lib", "modules", "platforms", "prompts", "public", "proxy.ts", "next.config.ts", "package-lock.json"]) {
    walk(path.join(ROOT, p));
  }
  hash.update(`${process.env.NEXT_PUBLIC_SUPABASE_URL}|${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`);
  return hash.digest("hex");
}

async function buildIfNeeded() {
  const stampFile = path.join(ROOT, ".next", "launcher-stamp");
  const stamp = buildStamp();
  if (existsSync(path.join(ROOT, ".next", "BUILD_ID")) && existsSync(stampFile) && readFileSync(stampFile, "utf8") === stamp) {
    info(c.dim("Application déjà compilée."));
    return;
  }
  info("Compilation de l'application (1 à 3 minutes)…");
  const { code, out } = await run(process.execPath, [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "build"], {
    quiet: true,
    env: { NEXT_TELEMETRY_DISABLED: "1" },
  });
  if (code !== 0) {
    console.error(out.split(/\r?\n/).slice(-40).join("\n"));
    throw new LaunchError("La compilation a échoué.", "Le détail est affiché ci-dessus.");
  }
  mkdirSync(path.join(ROOT, ".next"), { recursive: true });
  writeFileSync(stampFile, stamp);
  info("Compilation terminée.");
}

function portFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => srv.close(() => resolve(true)));
    srv.listen(port, "127.0.0.1");
  });
}

async function appResponds() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/login`, { redirect: "manual" });
    return res.status < 500;
  } catch {
    return false;
  }
}

const children = [];

function startApp() {
  const child = spawn(
    process.execPath,
    [path.join(ROOT, "node_modules", "next", "dist", "bin", "next"), "start", "-H", "127.0.0.1", "-p", String(PORT)],
    { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" } },
  );
  children.push(child);
  child.stderr.on("data", (d) => process.stderr.write(c.dim(`[app] ${d}`)));
  child.on("exit", (code) => {
    if (!shuttingDown) {
      console.error(c.red(`\nL'application s'est arrêtée (code ${code}).`));
      shutdown(1);
    }
  });
}

/** Calls the worker route every minute (stand-in for pg_cron in production). */
function startWorker() {
  const secret = process.env.CRON_SECRET;
  const tick = async () => {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/api/worker`, { method: "POST", headers: { Authorization: `Bearer ${secret}` } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) console.error(c.red(`[tâches] erreur ${res.status}`));
      else if (body.processed > 0) console.log(c.dim(`[tâches] ${body.processed} tâche(s) exécutée(s)`));
    } catch {
      // app restarting: next tick
    }
  };
  setTimeout(tick, 5000);
  return setInterval(tick, 60_000);
}

let shuttingDown = false;
function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) child.kill();
  console.log("\nStudio arrêté. La base de données reste disponible pour le prochain démarrage.");
  process.exit(code);
}

/* ------------------------------------------------------------------ */

async function main() {
  console.log(c.bold("\nStudio multi-marques : démarrage local"));

  step("Vérification de Node.js");
  checkNode();
  info(c.dim(`Node.js ${process.versions.node}`));

  if (await appResponds()) {
    console.log(c.green(`\nLe studio tourne déjà : ${APP_URL}`));
    openBrowser(APP_URL);
    return;
  }

  step("Dépendances");
  await installDependencies();

  step("Docker");
  await ensureDocker();

  step("Base de données locale");
  const status = await startSupabase();

  step("Configuration (.env.local)");
  configureEnv(status);
  info(c.dim("Fichier .env.local à jour."));

  step("Compte local");
  await ensureLocalAccount();

  step("Compilation");
  await buildIfNeeded();

  step("Démarrage");
  if (!(await portFree(PORT))) {
    throw new LaunchError(`Le port ${PORT} est déjà utilisé par un autre programme.`, "Ferme ce programme, ou lance avec STUDIO_PORT=3001.");
  }
  startApp();
  for (let i = 0; i < 120 && !(await appResponds()); i++) await sleep(500);
  if (!(await appResponds())) throw new LaunchError("L'application ne répond pas.", "Le détail est affiché ci-dessus.");
  startWorker();

  console.log(`
${c.green(c.bold("Le studio est prêt :"))} ${c.bold(APP_URL)}

  Identifiant   : ${process.env.LOCAL_LOGIN_EMAIL}
  Mot de passe  : ${process.env.LOCAL_LOGIN_PASSWORD}
  (déjà préremplis sur la page de connexion)

  Base de données (Supabase Studio) : ${status.STUDIO_URL ?? "http://127.0.0.1:54323"}
  Clés d'API : à ajouter dans .env.local, puis relancer ce fichier.

  ${c.dim("Laisse cette fenêtre ouverte pendant que tu utilises le studio.")}
  ${c.dim("Pour l'arrêter : ferme la fenêtre ou appuie sur Ctrl+C.")}
`);
  openBrowser(APP_URL);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

main().catch((e) => {
  if (e instanceof LaunchError) {
    console.error(`\n${c.red(c.bold("Problème :"))} ${e.message}`);
    if (e.help) console.error(`  ${e.help}`);
    if (e.url) {
      console.error(`  ${e.url}`);
      openBrowser(e.url);
    }
  } else {
    console.error(c.red("\nErreur inattendue :"), e);
  }
  for (const child of children) child.kill();
  process.exit(1);
});
