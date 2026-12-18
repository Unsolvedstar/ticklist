import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { PASSWORD, startApp } from "./support.js";

describe("lists and items", () => {
  let app;
  before(async () => (app = await startApp()));
  after(() => app.stop());

  const createList = async (person, name = "Groceries") => (await person.post("/api/lists", { name })).body.list;
  const addItem = async (person, list, text) => (await person.post(`/api/lists/${list.id}/items`, { text })).body.item;

  test("a list can be created, renamed and deleted", async () => {
    const person = await app.person();
    const list = await createList(person, "  Groceries ");
    assert.equal(list.name, "Groceries");
    assert.equal((await person.patch(`/api/lists/${list.id}`, { name: "Weekly shop" })).body.list.name, "Weekly shop");
    assert.deepEqual((await person.get("/api/lists")).body.lists, [{ id: list.id, name: "Weekly shop", openCount: 0 }]);
    assert.equal((await person.delete(`/api/lists/${list.id}`)).status, 204);
    assert.deepEqual((await person.get("/api/lists")).body.lists, []);
    assert.equal((await person.get(`/api/lists/${list.id}`)).status, 404);
  });

  test("an item can be added, edited, marked done, marked not done and deleted", async () => {
    const person = await app.person();
    const list = await createList(person);
    const item = await addItem(person, list, "Milk");
    assert.deepEqual({ text: item.text, done: item.done }, { text: "Milk", done: false });

    const change = async (body) => (await person.patch(`/api/items/${item.id}`, body)).body.item;
    assert.deepEqual(await change({ text: "Oat milk" }), { id: item.id, text: "Oat milk", done: false });
    assert.deepEqual(await change({ done: true }), { id: item.id, text: "Oat milk", done: true });
    assert.deepEqual(await change({ done: false }), { id: item.id, text: "Oat milk", done: false });

    assert.equal((await person.delete(`/api/items/${item.id}`)).status, 204);
    assert.deepEqual((await person.get(`/api/lists/${list.id}`)).body.items, []);
  });

  test("each list shows how many of its items are open", async () => {
    const person = await app.person();
    const groceries = await createList(person, "Groceries");
    await createList(person, "Empty");
    await addItem(person, groceries, "Milk");
    await addItem(person, groceries, "Bread");
    const eggs = await addItem(person, groceries, "Eggs");
    await person.patch(`/api/items/${eggs.id}`, { done: true });
    const { lists } = (await person.get("/api/lists")).body;
    assert.deepEqual(
      lists.map((list) => [list.name, list.openCount]),
      [
        ["Groceries", 2],
        ["Empty", 0],
      ],
    );
  });

  test("clearing done items keeps the open ones", async () => {
    const person = await app.person();
    const list = await createList(person);
    await addItem(person, list, "Milk");
    const bread = await addItem(person, list, "Bread");
    await person.patch(`/api/items/${bread.id}`, { done: true });
    assert.equal((await person.delete(`/api/lists/${list.id}/done-items`)).status, 204);
    const { items } = (await person.get(`/api/lists/${list.id}`)).body;
    assert.deepEqual(items.map((item) => item.text), ["Milk"]);
  });

  test("the same lists and items appear on another device", async () => {
    const laptop = await app.person();
    const list = await createList(laptop);
    const item = await addItem(laptop, list, "Milk");
    const phone = app.browser();
    await phone.post("/api/login", { email: laptop.email, password: PASSWORD });
    assert.deepEqual((await phone.get(`/api/lists/${list.id}`)).body.items, [item]);
  });

  test("nobody can read or change someone else's lists and items", async () => {
    const owner = await app.person();
    const list = await createList(owner, "Private");
    const open = await addItem(owner, list, "Open secret");
    const done = await addItem(owner, list, "Done secret");
    await owner.patch(`/api/items/${done.id}`, { done: true });
    const original = (await owner.get(`/api/lists/${list.id}`)).body;

    const stranger = await app.person();
    const attempts = [
      await stranger.get(`/api/lists/${list.id}`),
      await stranger.patch(`/api/lists/${list.id}`, { name: "Taken over" }),
      await stranger.delete(`/api/lists/${list.id}`),
      await stranger.post(`/api/lists/${list.id}/items`, { text: "Planted" }),
      await stranger.delete(`/api/lists/${list.id}/done-items`),
      await stranger.patch(`/api/items/${open.id}`, { text: "Changed", done: true }),
      await stranger.delete(`/api/items/${open.id}`),
    ];
    for (const attempt of attempts) {
      assert.equal(attempt.status, 404);
      assert.ok(!JSON.stringify(attempt.body).includes("secret"));
    }
    assert.deepEqual((await stranger.get("/api/lists")).body.lists, []);
    assert.deepEqual((await owner.get(`/api/lists/${list.id}`)).body, original);
  });

  test("unusable input is refused with a clear message", async () => {
    const person = await app.person();
    const list = await createList(person);
    const item = await addItem(person, list, "Milk");
    const refused = [
      [await person.post("/api/lists", { name: "   " }), /Give the list a name/],
      [await person.post("/api/lists", { name: "x".repeat(101) }), /100 characters/],
      [await person.post("/api/lists", { name: { not: "text" } }), /Give the list a name/],
      [await person.post(`/api/lists/${list.id}/items`, { text: "" }), /Write what needs doing/],
      [await person.patch(`/api/items/${item.id}`, { text: "" }), /Write what needs doing/],
      [await person.patch(`/api/items/${item.id}`, { done: "yes" }), /true or false/],
      [await person.patch(`/api/items/${item.id}`, {}), /Send text, done or both/],
    ];
    for (const [response, message] of refused) {
      assert.equal(response.status, 400);
      assert.match(response.body.error, message);
    }
    assert.equal((await person.get("/api/lists/not-an-id")).status, 404);
    assert.equal((await person.get("/api/nothing-here")).status, 404);
  });

  test("text is kept exactly as typed, including HTML and emoji", async () => {
    const person = await app.person();
    const list = await createList(person);
    const text = `<img src=x onerror="alert(1)"> & 'quotes' 🛒`;
    await addItem(person, list, text);
    assert.equal((await person.get(`/api/lists/${list.id}`)).body.items[0].text, text);
  });
});
