// Loads .env.local then .env (Node >= 20.12), without overriding real env vars.
import { existsSync } from "node:fs";

export function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    if (existsSync(file)) {
      try {
        process.loadEnvFile(file);
      } catch {
        // ignore malformed files; missing keys are reported by the caller
      }
    }
  }
}
