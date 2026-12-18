// Settings, read from the environment and from .env if there is one.
try {
  process.loadEnvFile();
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}

const { env } = process;
const production = env.NODE_ENV === "production";

if (production && !env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set in production.");
}

export const config = {
  port: Number(env.PORT) || 3000,
  databaseUrl: env.DATABASE_URL,
  // Session cookies are sent over HTTPS only, except on a developer's own computer.
  secureCookies: production,
  // How many proxies in front of the app to believe about the visitor's address.
  trustProxy: env.VERCEL ? 1 : Number(env.TRUST_PROXY) || 0,
};
