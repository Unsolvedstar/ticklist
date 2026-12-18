// Talks to the server, and shows its answers on forms.

export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export async function api(method, path, body) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your connection, then try again.");
  }
  if (response.status === 204) return null;
  const answer = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(response.status, answer.error ?? "Something went wrong. Try again in a moment.", answer.fields);
  }
  return answer;
}

// Runs `action` with the form's values each time the form is sent. If the server refuses, shows each problem beside its
// field, or in the form's own message when it isn't about one field.
export function onSubmit(form, action) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("[type=submit]");
    if (button.disabled) return;
    button.disabled = true;
    clearErrors(form);
    try {
      await action(Object.fromEntries(new FormData(form)));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      showErrors(form, error);
    } finally {
      button.disabled = false;
    }
  });
}

export function clearErrors(form) {
  for (const message of form.querySelectorAll(".field-error, .form-error")) message.textContent = "";
  for (const input of form.querySelectorAll("[aria-invalid]")) input.removeAttribute("aria-invalid");
}

function showErrors(form, error) {
  const inputs = Object.keys(error.fields).map((name) => form.elements[name]);
  for (const input of inputs) {
    input.setAttribute("aria-invalid", "true");
    document.getElementById(`${input.id}-error`).textContent = error.fields[input.name];
  }
  if (inputs.length) inputs[0].focus();
  else form.querySelector(".form-error").textContent = error.message;
}
