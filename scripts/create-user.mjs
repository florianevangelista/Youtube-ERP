#!/usr/bin/env node
// Creates (or updates the password of) the app user in Supabase Auth.
// Usage: npm run user:create -- <email> <password>
// Sign-ups are disabled in the app: this is the only way to create the account.
import { createClient } from "@supabase/supabase-js";
import { loadEnv } from "./env.mjs";

loadEnv();
const [email, password] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!email || !password) {
  console.error("Usage : npm run user:create -- <email> <mot de passe>");
  process.exit(1);
}
if (password.length < 10) {
  console.error("Choisissez un mot de passe d'au moins 10 caractères.");
  process.exit(1);
}
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY doivent être définis (.env.local).");
  process.exit(1);
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (!error) {
  console.log(`Utilisateur créé : ${data.user.email} (${data.user.id})`);
  process.exit(0);
}
if (!/already|registered|exists/i.test(error.message)) {
  console.error(`Échec : ${error.message}`);
  process.exit(1);
}
// Existing user: update the password.
let page = 1;
for (;;) {
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (listError) {
    console.error(`Échec : ${listError.message}`);
    process.exit(1);
  }
  const user = list.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (user) {
    const { error: upd } = await admin.auth.admin.updateUserById(user.id, { password });
    if (upd) {
      console.error(`Échec : ${upd.message}`);
      process.exit(1);
    }
    console.log(`Mot de passe mis à jour pour ${email}.`);
    process.exit(0);
  }
  if (list.users.length < 200) break;
  page++;
}
console.error("Utilisateur introuvable.");
process.exit(1);
