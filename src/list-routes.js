// Lists and their items. Every query includes the logged-in user's id, so someone else's list or item behaves exactly
// like one that doesn't exist, whatever id is put in the URL or the request.
import { Router } from "express";
import { HttpError, notFound } from "./errors.js";
import * as valid from "./validate.js";

export function listRoutes(db) {
  const router = Router();

  router.get("/lists", async (req, res) => {
    const lists = await db.query(
      `select lists.id, lists.name, count(items.id) filter (where not items.done)::int as "openCount"
       from lists left join items on items.list_id = lists.id
       where lists.user_id = $1
       group by lists.id order by lists.created_at, lists.id`,
      [req.user.id],
    );
    res.json({ lists });
  });

  router.post("/lists", async (req, res) => {
    const name = valid.listName(req.body?.name);
    const [list] = await db.query("insert into lists (user_id, name) values ($1, $2) returning id, name", [
      req.user.id,
      name,
    ]);
    res.status(201).json({ list: { ...list, openCount: 0 } });
  });

  router.get("/lists/:id", async (req, res) => {
    const listId = valid.id(req.params.id, "list");
    const [list] = await db.query("select id, name from lists where id = $1 and user_id = $2", [listId, req.user.id]);
    if (!list) throw notFound("list");
    const items = await db.query("select id, text, done from items where list_id = $1 order by created_at, id", [
      list.id,
    ]);
    res.json({ list, items });
  });

  router.patch("/lists/:id", async (req, res) => {
    const listId = valid.id(req.params.id, "list");
    const name = valid.listName(req.body?.name);
    const [list] = await db.query("update lists set name = $3 where id = $1 and user_id = $2 returning id, name", [
      listId,
      req.user.id,
      name,
    ]);
    if (!list) throw notFound("list");
    res.json({ list });
  });

  router.delete("/lists/:id", async (req, res) => {
    const listId = valid.id(req.params.id, "list");
    const deleted = await db.query("delete from lists where id = $1 and user_id = $2 returning id", [
      listId,
      req.user.id,
    ]);
    if (!deleted.length) throw notFound("list");
    res.status(204).end();
  });

  router.post("/lists/:id/items", async (req, res) => {
    const listId = valid.id(req.params.id, "list");
    const text = valid.itemText(req.body?.text);
    const [item] = await db.query(
      `insert into items (list_id, text) select id, $3 from lists where id = $1 and user_id = $2
       returning id, text, done`,
      [listId, req.user.id, text],
    );
    if (!item) throw notFound("list");
    res.status(201).json({ item });
  });

  router.delete("/lists/:id/done-items", async (req, res) => {
    const listId = valid.id(req.params.id, "list");
    const [list] = await db.query("select id from lists where id = $1 and user_id = $2", [listId, req.user.id]);
    if (!list) throw notFound("list");
    await db.query("delete from items where list_id = $1 and done", [list.id]);
    res.status(204).end();
  });

  // Changes the text, the done mark, or both.
  router.patch("/items/:id", async (req, res) => {
    const itemId = valid.id(req.params.id, "item");
    const { text, done } = req.body ?? {};
    if (text === undefined && done === undefined) throw new HttpError(400, "Send text, done or both.");
    const [item] = await db.query(
      `update items set text = coalesce($3::text, items.text), done = coalesce($4::boolean, items.done)
       from lists where items.id = $1 and lists.id = items.list_id and lists.user_id = $2
       returning items.id, items.text, items.done`,
      [
        itemId,
        req.user.id,
        text === undefined ? null : valid.itemText(text),
        done === undefined ? null : valid.itemDone(done),
      ],
    );
    if (!item) throw notFound("item");
    res.json({ item });
  });

  router.delete("/items/:id", async (req, res) => {
    const itemId = valid.id(req.params.id, "item");
    const deleted = await db.query(
      `delete from items using lists where items.id = $1 and lists.id = items.list_id and lists.user_id = $2
       returning items.id`,
      [itemId, req.user.id],
    );
    if (!deleted.length) throw notFound("item");
    res.status(204).end();
  });

  return router;
}
