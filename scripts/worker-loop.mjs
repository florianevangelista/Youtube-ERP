#!/usr/bin/env node
// Local development stand-in for pg_cron: calls the worker route every minute.
// Usage: npm run worker   (with `npm run dev` running in another terminal)
import { loadEnv } from "./env.mjs";

loadEnv();
const base = process.env.APP_URL || "http://localhost:3000";
const secret = process.env.CRON_SECRET;
const interval = Number(process.env.WORKER_INTERVAL_MS || 60_000);

if (!secret) {
  console.error("CRON_SECRET doit être défini dans .env.local.");
  process.exit(1);
}

async function tick() {
  const started = Date.now();
  try {
    const res = await fetch(`${base}/api/worker`, { method: "POST", headers: { Authorization: `Bearer ${secret}` } });
    const body = await res.text();
    console.log(`[${new Date().toISOString()}] ${res.status} ${body.slice(0, 300)} (${Date.now() - started} ms)`);
  } catch (e) {
    console.error(`[${new Date().toISOString()}] worker injoignable : ${e instanceof Error ? e.message : e}`);
  }
}

await tick();
setInterval(tick, interval);
