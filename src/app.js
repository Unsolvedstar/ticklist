// The whole web app as one Express app, used by server.js (an ordinary server) and api/index.js (Vercel).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import express from "express";
import helmet from "helmet";
import { authRoutes } from "./auth-routes.js";
import { HttpError } from "./errors.js";
import { listRoutes } from "./list-routes.js";
import { createSessions } from "./sessions.js";

const page = (name) => readFileSync(new URL(`../views/${name}.html`, import.meta.url), "utf8");
const pages = {
  app: page("app"),
  login: page("login"),
  signup: page("signup"),
  notFound: page("not-found"),
};

export function createApp(db, { secureCookies = false, trustProxy = 0 } = {}) {
  const app = express();
  const sessions = createSessions(db, { secureCookies });

  app.set("trust proxy", trustProxy);
  app.use(securityHeaders());
  app.use(express.static(fileURLToPath(new URL("../public", import.meta.url))));
  app.use((req, res, next) => {
    // Stops the Back button from showing someone's lists after they sign out.
    res.set("Cache-Control", "no-store");
    next();
  });

  app.use("/api", refuseOtherSites, express.json({ limit: "20kb" }));
  app.use(sessions.load);

  app.use("/api", authRoutes(db, sessions));
  app.use("/api", (req, res, next) => {
    if (!req.user) throw new HttpError(401, "Sign in to continue.");
    next();
  });
  app.get("/api/me", (req, res) => res.json({ user: { name: req.user.name, email: req.user.email } }));
  app.use("/api", listRoutes(db));
  app.use("/api", () => {
    throw new HttpError(404, "There is nothing at this address.");
  });

  for (const name of ["login", "signup"]) {
    app.get(`/${name}`, (req, res) => (req.user ? res.redirect("/") : res.send(pages[name])));
  }
  app.use((req, res, next) => (req.user ? next() : res.redirect("/login")));
  app.get(["/", "/lists/:id"], (req, res) => res.send(pages.app));
  app.use((req, res) => res.status(404).send(pages.notFound));

  app.use(sendError);
  return app;
}

function securityHeaders() {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
      },
    },
  });
}

// Refuses changes that another website tries to make through a logged-in visitor's browser (CSRF). The session cookie is
// also SameSite=Lax, so this is a second line of defence.
function refuseOtherSites(req, res, next) {
  if (["GET", "HEAD"].includes(req.method)) return next();
  const { origin } = req.headers;
  if (origin && (!URL.canParse(origin) || new URL(origin).host !== req.host)) {
    throw new HttpError(403, "This request came from another site.");
  }
  next();
}

// Express recognises an error handler by its four parameters.
function sendError(error, req, res, next) {
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message, fields: error.fields });
  }
  // Raised by Express itself, for example when the request body isn't valid JSON or is too large.
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: "The app couldn't read that request." });
  }
  console.error(error);
  res.status(500).json({ error: "Something went wrong on our side. Try again in a moment." });
}
