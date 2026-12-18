// Starts the real app on a free port with its own database, and gives each test browsers of its own to use it with.
import { createApp } from "../src/app.js";
import { connect } from "../src/db.js";

export const PASSWORD = "correct horse battery";
let people = 0;

export const newEmail = () => `person${++people}.${process.pid}.${Date.now()}@example.com`;

export async function startApp() {
  // In memory by default. Set TEST_DATABASE_URL to run the same tests against a PostgreSQL server.
  const db = await connect({ url: process.env.TEST_DATABASE_URL });
  const server = createApp(db).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const origin = `http://localhost:${server.address().port}`;

  return {
    db,
    origin,
    browser: () => createBrowser(origin),
    // A new person, signed up and logged in.
    async person() {
      const email = newEmail();
      const browser = createBrowser(origin);
      await browser.post("/api/signup", { name: "Thandi", email, password: PASSWORD });
      return Object.assign(browser, { email });
    },
    async stop() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  };
}

// Sends requests and keeps cookies, as a browser does.
function createBrowser(origin) {
  const cookies = new Map();

  async function request(method, path, body, headers = {}) {
    const response = await fetch(origin + path, {
      method,
      redirect: "manual",
      headers: {
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        Cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    for (const line of response.headers.getSetCookie()) {
      const [name, value] = line.split(";")[0].split("=");
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    const text = await response.text();
    const isJson = response.headers.get("content-type")?.includes("application/json");
    return { status: response.status, headers: response.headers, body: isJson ? JSON.parse(text) : text };
  }

  return {
    cookies,
    request,
    get: (path) => request("GET", path),
    post: (path, body = {}) => request("POST", path, body),
    patch: (path, body) => request("PATCH", path, body),
    delete: (path) => request("DELETE", path),
  };
}
