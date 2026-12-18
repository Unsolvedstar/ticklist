// Checks on what people send. Each returns the cleaned value or throws an HttpError that names the field.
import { HttpError, notFound } from "./errors.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// PostgreSQL text cannot hold the null character, so it is dropped.
const clean = (value) => (typeof value === "string" ? value.replaceAll("\0", "").trim() : "");

function required(field, value, maxLength, emptyMessage) {
  const text = clean(value);
  if (!text) throw new HttpError(400, emptyMessage, { [field]: emptyMessage });
  if (text.length > maxLength) {
    const message = `Use ${maxLength} characters or fewer.`;
    throw new HttpError(400, message, { [field]: message });
  }
  return text;
}

export const listName = (value) => required("name", value, 100, "Give the list a name.");
export const itemText = (value) => required("text", value, 500, "Write what needs doing.");

export function itemDone(value) {
  if (typeof value !== "boolean") throw new HttpError(400, "done must be true or false.");
  return value;
}

// An id that isn't a UUID can't belong to anything, so it gets the same answer as one that doesn't exist.
export function id(value, what) {
  if (!UUID.test(value)) throw notFound(what);
  return value;
}

// Signing in only needs an email and a password. Signing up also needs a name, and the rules are stricter.
export function credentials(body, { signingUp = false } = {}) {
  const name = clean(body?.name);
  const email = clean(body?.email).toLowerCase();
  const password = typeof body?.password === "string" ? body.password : "";
  const fields = {};

  if (signingUp && !name) fields.name = "Enter your name.";
  else if (signingUp && name.length > 60) fields.name = "Use 60 characters or fewer.";

  if (!email) fields.email = "Enter your email address.";
  else if (signingUp && (!EMAIL.test(email) || email.length > 254)) {
    fields.email = "Enter a full email address, like name@example.com.";
  }

  if (!password) fields.password = signingUp ? "Choose a password." : "Enter your password.";
  else if (signingUp && password.length < 8) fields.password = "Use at least 8 characters.";
  else if (password.length > 200) fields.password = "Use 200 characters or fewer.";

  const problems = Object.values(fields);
  if (problems.length) throw new HttpError(400, problems.join(" "), fields);
  return { name, email, password };
}
