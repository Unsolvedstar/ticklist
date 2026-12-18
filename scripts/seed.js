// Creates the account in SEED_EMAIL and SEED_PASSWORD with two sample lists. Running it again puts the account back to
// that state, including its password. It uses the same database as the app (DATABASE_URL, or ./data).
import { createUser } from "../src/auth-routes.js";
import { config } from "../src/config.js";
import { connect } from "../src/db.js";
import { credentials } from "../src/validate.js";

const SAMPLE_LISTS = {
  "Demo day": [
    ["Agree who presents", true],
    ["Write the README", true],
    ["Test the app on a phone", false],
    ["Record a three-minute walkthrough", false],
  ],
  Groceries: [
    ["Maize meal", true],
    ["Tomatoes", false],
    ["Rooibos tea", false],
  ],
};

const { SEED_EMAIL, SEED_PASSWORD } = process.env;
if (!SEED_EMAIL || !SEED_PASSWORD) {
  console.error("Set SEED_EMAIL and SEED_PASSWORD in .env first (see .env.example).");
  process.exit(1);
}

const details = credentials({ name: "Guest", email: SEED_EMAIL, password: SEED_PASSWORD }, { signingUp: true });
const db = await connect({ url: config.databaseUrl, directory: "./data/pglite" });

await db.query("delete from users where email = $1", [details.email]);
const user = await createUser(db, details);
for (const [name, items] of Object.entries(SAMPLE_LISTS)) {
  const [list] = await db.query("insert into lists (user_id, name) values ($1, $2) returning id", [user.id, name]);
  for (const [text, done] of items) {
    await db.query("insert into items (list_id, text, done) values ($1, $2, $3)", [list.id, text, done]);
  }
}
await db.close();
console.log(`Ready: ${details.email} has ${Object.keys(SAMPLE_LISTS).length} sample lists.`);
