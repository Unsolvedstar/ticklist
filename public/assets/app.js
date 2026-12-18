// The lists page. The address says which list is open: "/" for none, "/lists/<id>" for one.
// Text people typed is only ever put on the page with textContent or .value, never as HTML.
import { api, ApiError, clearErrors, onSubmit } from "./api.js";

const $ = (id) => document.getElementById(id);

const state = {
  lists: [],
  list: null, // The open list: { id, name }
  items: [],
  filter: "all",
  editingId: null,
  missing: false, // The address names a list this person doesn't have.
};

// ---- Server calls ----

// Like api(), but goes to the sign-in page if the session has ended.
async function call(...request) {
  $("banner").textContent = ""; // Whatever went wrong before is out of date now.
  try {
    return await api(...request);
  } catch (error) {
    if (error.status !== 401) throw error;
    location.assign("/login");
    return new Promise(() => {}); // Nothing more should happen while the browser leaves.
  }
}

// For actions that aren't part of a form: shows a failure in the banner at the top of the page.
async function attempt(action) {
  try {
    await action();
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    $("banner").textContent = error.message;
  }
}

// ---- Drawing the page ----

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties);
  node.append(...children);
  return node;
}

function button(label, description, onclick, className = "") {
  const node = element("button", { type: "button", textContent: label, onclick, className });
  node.setAttribute("aria-label", description);
  return node;
}

const isOpen = (item) => !item.done;
const announce = (message) => ($("announcer").textContent = message);

function render() {
  const entry = state.lists.find((list) => list.id === state.list?.id);
  if (entry) Object.assign(entry, { name: state.list.name, openCount: state.items.filter(isOpen).length });
  document.title = `${state.list?.name ?? "Your lists"} · Ticklist`;
  document.body.dataset.view = state.list || state.missing ? "list" : "lists";
  renderLists();
  renderOpenList();
}

function renderLists() {
  $("lists").replaceChildren(
    ...state.lists.map((list) => {
      const link = element(
        "a",
        { href: `/lists/${list.id}` },
        element("span", { className: "name", textContent: list.name }),
        element("span", { className: "count", textContent: `${list.openCount} open` }),
      );
      link.dataset.link = "";
      if (list.id === state.list?.id) link.setAttribute("aria-current", "page");
      return element("li", {}, link);
    }),
  );
}

function renderOpenList() {
  $("list").hidden = !state.list;
  $("no-list").hidden = Boolean(state.list);
  if (!state.list) return renderNoList();

  $("list-name").textContent = state.list.name;
  for (const choice of document.querySelectorAll("[data-filter]")) {
    choice.setAttribute("aria-pressed", String(choice.dataset.filter === state.filter));
  }

  const open = state.items.filter(isOpen);
  const done = state.items.filter((item) => item.done);
  const shown = { all: [...open, ...done], open, done }[state.filter];
  $("filters").hidden = !state.items.length;
  $("clear-done").hidden = !done.length;
  $("items").replaceChildren(...shown.map((item) => (item.id === state.editingId ? editRow(item) : itemRow(item))));
  $("no-items").hidden = shown.length > 0;
  $("no-items").textContent = emptyMessage();
}

function renderNoList() {
  const [heading, text] = state.missing
    ? ["List not found", "That list doesn't exist, or it isn't yours. "]
    : state.lists.length
      ? ["Pick a list", "Open one of your lists to see what's on it."]
      : ["Start a list", "Give your first list a name, then add things to do."];
  $("no-list-heading").textContent = heading;
  $("no-list-text").textContent = text;
  if (state.missing) {
    const back = element("a", { href: "/", textContent: "Go to your lists" });
    back.dataset.link = "";
    $("no-list-text").append(back);
  }
}

function emptyMessage() {
  if (!state.items.length) return "Nothing here yet. Add the first item above.";
  return state.filter === "open" ? "Everything on this list is done." : "Nothing is done yet.";
}

function itemRow(item) {
  const checkbox = element("input", { type: "checkbox", checked: item.done });
  checkbox.addEventListener("change", () => setDone(item, checkbox));
  const row = element(
    "li",
    { className: item.done ? "item done" : "item" },
    element("label", {}, checkbox, element("span", { textContent: item.text })),
    element(
      "div",
      { className: "item-actions" },
      button("Edit", `Edit ${item.text}`, () => startEditing(item)),
      button("Delete", `Delete ${item.text}`, () => deleteItem(item), "danger"),
    ),
  );
  row.dataset.id = item.id;
  return row;
}

function editRow(item) {
  const input = element("input", { id: "edit-item", name: "text", value: item.text, maxLength: 500, autocomplete: "off" });
  input.setAttribute("aria-label", "Item text");
  input.setAttribute("aria-describedby", "edit-item-error");
  const form = element(
    "form",
    { noValidate: true },
    element(
      "div",
      { className: "edit" },
      input,
      element("button", { type: "submit", className: "solid", textContent: "Save" }),
      element("button", { type: "button", textContent: "Cancel", onclick: () => stopEditing(item) }),
    ),
    element("p", { id: "edit-item-error", className: "field-error" }),
    element("p", { className: "form-error", role: "alert" }),
  );
  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") stopEditing(item);
  });
  onSubmit(form, async ({ text }) => {
    const answer = await call("PATCH", `/items/${item.id}`, { text });
    Object.assign(item, answer.item);
    stopEditing(item);
  });
  return element("li", { className: "item" }, form);
}

// Drawing the items again removes the control that had the keyboard focus. Puts it back on the same item, or on the
// new-item box if that item is no longer shown.
function focusItem(id, selector) {
  const control = document.querySelector(`#items [data-id="${id}"] ${selector}`) ?? $("new-item-text");
  control.focus();
}

// ---- Items ----

onSubmit($("new-item"), async ({ text }) => {
  const { list } = state;
  const { item } = await call("POST", `/lists/${list.id}/items`, { text });
  if (state.list?.id !== list.id) return;
  $("new-item").reset();
  state.items.push(item);
  if (state.filter === "done") state.filter = "all";
  render();
  $("new-item-text").focus();
  announce(`Added ${item.text}`);
});

async function setDone(item, checkbox) {
  const done = checkbox.checked;
  checkbox.disabled = true;
  await attempt(async () => {
    const answer = await call("PATCH", `/items/${item.id}`, { done });
    Object.assign(item, answer.item);
    announce(`${item.text}: ${item.done ? "done" : "not done"}`);
  });
  if (!state.items.includes(item)) return; // Another list has been opened since.
  render(); // Also puts the tick back as it was if the change failed.
  if (!state.editingId) focusItem(item.id, "input");
}

function startEditing(item) {
  state.editingId = item.id;
  render();
  $("edit-item").select();
}

function stopEditing(item) {
  state.editingId = null;
  render();
  focusItem(item.id, "button");
}

const deleteItem = (item) =>
  attempt(async () => {
    await call("DELETE", `/items/${item.id}`);
    state.items = state.items.filter((other) => other.id !== item.id);
    render();
    $("new-item-text").focus();
    announce(`Deleted ${item.text}`);
  });

$("clear-done").addEventListener("click", () =>
  attempt(async () => {
    const { list } = state;
    await call("DELETE", `/lists/${list.id}/done-items`);
    if (state.list?.id !== list.id) return;
    state.items = state.items.filter(isOpen);
    state.filter = "all";
    render();
    $("new-item-text").focus();
    announce("Cleared the done items");
  }),
);

for (const choice of document.querySelectorAll("[data-filter]")) {
  choice.addEventListener("click", () => {
    state.filter = choice.dataset.filter;
    state.editingId = null;
    render();
  });
}

// ---- Lists ----

onSubmit($("new-list"), async ({ name }) => {
  const { list } = await call("POST", "/lists", { name });
  $("new-list").reset();
  state.lists.push(list);
  await go(`/lists/${list.id}`);
  $("new-item-text").focus();
});

function showRenameForm(show) {
  $("rename-form").hidden = !show;
  $("list-header").hidden = show;
  clearErrors($("rename-form"));
}

function stopRenaming() {
  showRenameForm(false);
  $("rename-list").focus();
}

$("rename-list").addEventListener("click", () => {
  showRenameForm(true);
  $("rename-name").value = state.list.name;
  $("rename-name").select();
});
$("rename-form").querySelector("[data-cancel]").addEventListener("click", stopRenaming);
$("rename-form").addEventListener("keydown", (event) => {
  if (event.key === "Escape") stopRenaming();
});
onSubmit($("rename-form"), async ({ name }) => {
  const answer = await call("PATCH", `/lists/${state.list.id}`, { name });
  const entry = state.lists.find((list) => list.id === answer.list.id);
  Object.assign(entry, answer.list);
  if (state.list?.id === answer.list.id) state.list = answer.list;
  render();
  stopRenaming();
});

$("delete-list").addEventListener("click", () => {
  const count = state.items.length;
  const contents = count === 0 ? "" : count === 1 ? " and its 1 item" : ` and its ${count} items`;
  $("confirm-title").textContent = `Delete “${state.list.name}”?`;
  $("confirm-text").textContent = `This deletes the list${contents}. You can't undo it.`;
  $("confirm-delete").returnValue = "cancel";
  $("confirm-delete").showModal();
});
$("confirm-delete").addEventListener("close", () => {
  if ($("confirm-delete").returnValue !== "delete") return;
  attempt(async () => {
    const { id, name } = state.list;
    await call("DELETE", `/lists/${id}`);
    state.lists = state.lists.filter((list) => list.id !== id);
    await go("/");
    $("new-list-name").focus();
    announce(`Deleted ${name}`);
  });
});

// ---- Moving between lists ----

// Shows whatever the address names.
async function showAddress() {
  const { pathname } = location;
  const id = pathname.match(/^\/lists\/([^/]+)$/)?.[1];
  let opened = { list: null, items: [] };
  let missing = false;
  if (id) {
    try {
      opened = await call("GET", `/lists/${id}`);
    } catch (error) {
      if (error.status !== 404) throw error;
      missing = true;
    }
    if (location.pathname !== pathname) return; // They have moved on to another list since.
  }
  Object.assign(state, opened, { missing, filter: "all", editingId: null });
  showRenameForm(false);
  clearErrors($("new-item"));
  render();
}

async function go(path) {
  history.pushState(null, "", path);
  await showAddress();
}

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-link]");
  if (!link || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  attempt(async () => {
    await go(link.pathname);
    if (state.list) $("list-name").focus();
  });
});
window.addEventListener("popstate", () => attempt(showAddress));

async function refresh() {
  const { filter } = state;
  state.lists = (await call("GET", "/lists")).lists;
  await showAddress();
  state.filter = filter;
  render();
}

// Picks up changes made on another device when someone comes back to this tab, unless they left something half-finished.
document.addEventListener("visibilitychange", () => {
  const busy = state.editingId || !$("rename-form").hidden || $("confirm-delete").open;
  if (document.visibilityState === "visible" && !busy) attempt(refresh);
});

$("sign-out").addEventListener("click", () =>
  attempt(async () => {
    await call("POST", "/logout");
    location.assign("/login");
  }),
);

attempt(async () => {
  const [{ user }] = await Promise.all([call("GET", "/me"), refresh()]);
  $("greeting").textContent = `Hi, ${user.name}`;
});
