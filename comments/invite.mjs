// Manage invite links for the comment section.
//
//   npm run invite -- "Name"                personal invite for one person
//   npm run invite -- "Calum" --admin       admin invite (can delete, sees edit history)
//   npm run invite -- --group "Friends"     one link for a group; each person picks a name
//   npm run invite -- --list                list people and group links
//   npm run invite -- --revoke 3            revoke person #3
//   npm run invite -- --revoke-group 2      stop group link #2 from letting new people in
//   npm run invite -- --revoke-group 2 --members   ...and revoke everyone who joined through it
//
// Add --remote to any of these to use the live database instead of the local one.

import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const positional = args.filter((a) => !a.startsWith("--"));
const remote = flag("--remote");
const base = remote ? "https://calumkessler.com" : "http://localhost:8787";

function d1(sql) {
  const out = execFileSync(
    "npx",
    ["wrangler", "d1", "execute", "calumkessler-comments", remote ? "--remote" : "--local", "--json", "--command", sql],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
  return JSON.parse(out)[0].results;
}

const quote = (s) => `'${String(s).replaceAll("'", "''")}'`;
const newToken = () => {
  const token = randomBytes(24).toString("base64url");
  return { token, hash: createHash("sha256").update(token).digest("hex") };
};
const idArg = () => {
  const id = Number(positional[0]);
  if (!Number.isInteger(id)) throw new Error("Give the id from --list");
  return id;
};

if (flag("--list")) {
  console.log("People:");
  console.table(d1("SELECT id, name, is_admin, revoked, group_id, created_at FROM users ORDER BY id"));
  console.log("Group links:");
  console.table(d1(
    `SELECT g.id, g.label, g.revoked, g.max_members, COUNT(u.id) AS members, g.created_at
       FROM groups g LEFT JOIN users u ON u.group_id = g.id GROUP BY g.id ORDER BY g.id`,
  ));
} else if (flag("--revoke")) {
  const id = idArg();
  d1(`UPDATE users SET revoked = 1 WHERE id = ${id}`);
  console.log(`Revoked person #${id}.`);
} else if (flag("--revoke-group")) {
  const id = idArg();
  d1(`UPDATE groups SET revoked = 1 WHERE id = ${id}`);
  if (flag("--members")) d1(`UPDATE users SET revoked = 1 WHERE group_id = ${id}`);
  console.log(`Revoked group link #${id}${flag("--members") ? " and everyone who joined through it" : ""}.`);
} else if (flag("--group")) {
  const label = (positional[0] || "").trim();
  if (!label) throw new Error('Usage: npm run invite -- --group "Label" [--remote]');
  const { token, hash } = newToken();
  d1(`INSERT INTO groups (label, token_hash) VALUES (${quote(label)}, '${hash}')`);
  console.log(`\nGroup link "${label}" (up to 50 people, each picks a name):\n\n  ${base}/?join=${token}\n`);
} else {
  const name = (positional[0] || "").trim();
  if (!name || name.length > 60) throw new Error('Usage: npm run invite -- "Name" [--admin] [--remote]');
  const { token, hash } = newToken();
  d1(`INSERT INTO users (name, token_hash, is_admin) VALUES (${quote(name)}, '${hash}', ${flag("--admin") ? 1 : 0})`);
  console.log(`\nInvite for ${name}${flag("--admin") ? " (admin)" : ""}:\n\n  ${base}/?invite=${token}\n`);
}
