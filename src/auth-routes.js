import { Router } from "express";
import { HttpError } from "./errors.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { createRateLimiter } from "./rate-limit.js";
import { credentials } from "./validate.js";

const UNIQUE_VIOLATION = "23505";

// The limits per address are generous because a whole office or classroom can share one.
const SIGN_UPS_PER_ADDRESS = { max: 30, minutes: 60 };
const LOG_INS_PER_ADDRESS = { max: 100, minutes: 15 };
const LOG_INS_PER_ACCOUNT_AND_ADDRESS = { max: 10, minutes: 15 };

export function authRoutes(db, sessions) {
  const router = Router();
  const limiter = createRateLimiter(db);

  router.post("/signup", async (req, res) => {
    const details = credentials(req.body, { signingUp: true });
    await limiter.hit(`signup:${req.ip}`, SIGN_UPS_PER_ADDRESS);
    const user = await createUser(db, details);
    await sessions.start(res, user.id);
    res.status(201).json({ user: { name: user.name, email: user.email } });
  });

  router.post("/login", async (req, res) => {
    const { email, password } = credentials(req.body);
    const accountKey = `login:${req.ip}:${email}`;
    await limiter.hit(`login:${req.ip}`, LOG_INS_PER_ADDRESS);
    await limiter.hit(accountKey, LOG_INS_PER_ACCOUNT_AND_ADDRESS);

    const [user] = await db.query("select id, name, email, password_hash from users where email = $1", [email]);
    if (!(await verifyPassword(password, user?.password_hash))) {
      throw new HttpError(401, "That email and password don't match an account.");
    }
    await limiter.reset(accountKey);
    await sessions.end(req, res);
    await sessions.start(res, user.id);
    res.json({ user: { name: user.name, email: user.email } });
  });

  router.post("/logout", async (req, res) => {
    await sessions.end(req, res);
    res.status(204).end();
  });

  return router;
}

export async function createUser(db, { name, email, password }) {
  const passwordHash = await hashPassword(password);
  try {
    const [user] = await db.query(
      "insert into users (name, email, password_hash) values ($1, $2, $3) returning id, name, email",
      [name, email, passwordHash],
    );
    return user;
  } catch (error) {
    if (error.code !== UNIQUE_VIOLATION) throw error;
    const message = "An account with this email already exists. Sign in instead.";
    throw new HttpError(409, message, { email: message });
  }
}
