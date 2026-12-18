import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { newEmail, PASSWORD, startApp } from "./support.js";

describe("accounts", () => {
  let app;
  before(async () => (app = await startApp()));
  after(() => app.stop());

  test("signing up logs the person in, and the session lasts between requests", async () => {
    const browser = app.browser();
    const email = newEmail();
    const signup = await browser.post("/api/signup", { name: " Thandi ", email, password: PASSWORD });
    assert.equal(signup.status, 201);
    assert.match(signup.headers.get("set-cookie"), /HttpOnly; SameSite=Lax/);
    assert.deepEqual((await browser.get("/api/me")).body, { user: { name: "Thandi", email } });
    assert.equal((await browser.get("/")).status, 200);
  });

  test("logging out ends the session, even for someone who kept the cookie", async () => {
    const person = await app.person();
    const kept = [...person.cookies][0].join("=");
    assert.equal((await person.post("/api/logout")).status, 204);
    assert.equal((await person.get("/api/me")).status, 401);
    assert.equal((await person.request("GET", "/api/me", undefined, { Cookie: kept })).status, 401);
  });

  test("an expired session no longer works", async () => {
    const person = await app.person();
    await app.db.query(
      `update sessions set expires_at = now() - interval '1 minute'
       where user_id = (select id from users where email = $1)`,
      [person.email],
    );
    assert.equal((await person.get("/api/me")).status, 401);
  });

  test("a registered person can log in, with the email in any case", async () => {
    const { email } = await app.person();
    const browser = app.browser();
    const login = await browser.post("/api/login", { email: ` ${email.toUpperCase()} `, password: PASSWORD });
    assert.equal(login.status, 200);
    assert.equal((await browser.get("/api/me")).body.user.email, email);
  });

  test("a wrong password and an unknown email get the same answer", async () => {
    const { email } = await app.person();
    const wrongPassword = await app.browser().post("/api/login", { email, password: "not the password" });
    const unknownEmail = await app.browser().post("/api/login", { email: newEmail(), password: PASSWORD });
    assert.equal(wrongPassword.status, 401);
    assert.equal(unknownEmail.status, 401);
    assert.deepEqual(wrongPassword.body, unknownEmail.body);
  });

  test("a second account with the same email is refused", async () => {
    const { email } = await app.person();
    const details = { name: "Someone else", email: email.toUpperCase(), password: PASSWORD };
    const again = await app.browser().post("/api/signup", details);
    assert.equal(again.status, 409);
    assert.match(again.body.fields.email, /already exists/);
  });

  test("empty and unusable fields are explained one by one", async () => {
    const browser = app.browser();
    for (const path of ["/api/signup", "/api/login"]) {
      const empty = await browser.post(path, { name: "", email: " ", password: "" });
      assert.equal(empty.status, 400);
      assert.ok(empty.body.fields.email);
      assert.ok(empty.body.fields.password);
      assert.equal(Boolean(empty.body.fields.name), path === "/api/signup");
    }
    const poor = await browser.post("/api/signup", { email: "not-an-email", password: "short" });
    assert.match(poor.body.fields.email, /full email address/);
    assert.match(poor.body.fields.password, /8 characters/);
  });

  test("neither the password nor the session token is stored as it is", async () => {
    const person = await app.person();
    const [{ stored }] = await app.db.query("select password_hash as stored from users where email = $1", [person.email]);
    assert.match(stored, /^scrypt\$/);
    assert.ok(!stored.includes(PASSWORD));
    const token = person.cookies.get("session");
    assert.ok(token);
    assert.equal((await app.db.query("select 1 from sessions where token_hash = $1", [token])).length, 0);
  });

  test("repeated wrong passwords are stopped", async () => {
    const { email } = await app.person();
    const browser = app.browser();
    const statuses = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await browser.post("/api/login", { email, password: "wrong" })).status);
    }
    assert.deepEqual(statuses, [...Array(10).fill(401), 429]);
  });

  test("signed-out visitors are sent to the log-in page and get no data", async () => {
    const browser = app.browser();
    for (const path of ["/", "/lists/0b0c5a52-8a3c-4f9e-9d0e-0d6f3c1f2a11", "/anything"]) {
      const response = await browser.get(path);
      assert.equal(response.status, 302);
      assert.equal(response.headers.get("location"), "/login");
    }
    assert.equal((await browser.get("/login")).status, 200);
    assert.equal((await browser.get("/signup")).status, 200);
    assert.equal((await browser.get("/api/lists")).status, 401);
    assert.equal((await browser.post("/api/lists", { name: "Sneaky" })).status, 401);
  });

  test("changes asked for by another website are refused", async () => {
    const person = await app.person();
    const send = (origin) => person.request("POST", "/api/lists", { name: "Planted" }, { Origin: origin });
    assert.equal((await send("https://evil.example")).status, 403);
    assert.equal((await send("null")).status, 403);
    assert.equal((await send(app.origin)).status, 201);
  });
});
