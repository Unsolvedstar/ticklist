// Counts attempts in the database, because on serverless hosting each request may reach a different copy of the app.
import { createHash } from "node:crypto";
import { HttpError } from "./errors.js";

// Keys contain addresses and emails, so only their hash is stored.
const hash = (key) => createHash("sha256").update(key).digest("hex");

export function createRateLimiter(db) {
  return {
    // Counts one attempt, and throws once there have been more than `max` within `minutes`.
    async hit(key, { max, minutes }) {
      const [row] = await db.query(
        `insert into rate_limits as r (key, count, resets_at) values ($1, 1, now() + make_interval(mins => $2))
         on conflict (key) do update set
           count = case when r.resets_at < now() then 1 else r.count + 1 end,
           resets_at = case when r.resets_at < now() then excluded.resets_at else r.resets_at end
         returning count, ceil(extract(epoch from resets_at - now()) / 60)::int as minutes_left`,
        [hash(key), minutes],
      );
      if (row.count > max) {
        const wait = row.minutes_left === 1 ? "1 minute" : `${row.minutes_left} minutes`;
        throw new HttpError(429, `Too many attempts. Try again in ${wait}.`);
      }
    },

    async reset(key) {
      await db.query("delete from rate_limits where key = $1 or resets_at < now()", [hash(key)]);
    },
  };
}
