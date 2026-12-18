// Log-in sessions. The browser holds a random token in a cookie that scripts can't read; the database holds only the
// token's hash, so a leaked copy of the database can't be used to log in as anyone.
import { createHash, randomBytes } from "node:crypto";

const LIFETIME_DAYS = 30;
const hash = (token) => createHash("sha256").update(token).digest("hex");

export function createSessions(db, { secureCookies }) {
  // Browsers only accept the __Host- prefix on a Secure cookie that belongs to this exact host.
  const cookieName = secureCookies ? "__Host-session" : "session";
  const cookieOptions = { httpOnly: true, sameSite: "lax", secure: secureCookies, path: "/" };

  function tokenFrom(req) {
    for (const pair of (req.headers.cookie ?? "").split(";")) {
      const [name, value] = pair.trim().split("=");
      if (name === cookieName) return value;
    }
    return undefined;
  }

  return {
    async start(res, userId) {
      const token = randomBytes(32).toString("base64url");
      await db.query("delete from sessions where expires_at < now()");
      await db.query(
        "insert into sessions (token_hash, user_id, expires_at) values ($1, $2, now() + make_interval(days => $3))",
        [hash(token), userId, LIFETIME_DAYS],
      );
      res.cookie(cookieName, token, { ...cookieOptions, maxAge: LIFETIME_DAYS * 24 * 60 * 60 * 1000 });
    },

    async end(req, res) {
      const token = tokenFrom(req);
      if (token) await db.query("delete from sessions where token_hash = $1", [hash(token)]);
      res.clearCookie(cookieName, cookieOptions);
    },

    // Middleware: sets req.user to { id, name, email }, or leaves it undefined for a signed-out visitor.
    async load(req, res, next) {
      const token = tokenFrom(req);
      if (token) {
        [req.user] = await db.query(
          `select users.id, users.name, users.email from sessions join users on users.id = sessions.user_id
           where sessions.token_hash = $1 and sessions.expires_at > now()`,
          [hash(token)],
        );
      }
      next();
    },
  };
}
