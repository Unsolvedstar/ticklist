// The sign-in and sign-up pages. The form's action says which of the two this is.
import { api, onSubmit } from "./api.js";

const form = document.getElementById("auth-form");
const path = new URL(form.action).pathname.replace("/api", "");

onSubmit(form, async (details) => {
  await api("POST", path, details);
  location.assign("/");
});
