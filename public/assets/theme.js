// Light or dark mode. Follows the device until someone uses the switch, then remembers their choice in this browser.
// Loaded in <head> as an ordinary script, so the colours are set before the page is drawn and the wrong ones never flash.
const deviceDark = matchMedia("(prefers-color-scheme: dark)");

function applyTheme() {
  const dark = (localStorage.getItem("theme") ?? (deviceDark.matches ? "dark" : "light")) === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document.getElementById("dark-mode")?.setAttribute("aria-pressed", String(dark));
}

applyTheme();
deviceDark.addEventListener("change", applyTheme);
window.addEventListener("storage", applyTheme); // Changed in another tab.

document.addEventListener("DOMContentLoaded", () => {
  applyTheme();
  document.getElementById("dark-mode").addEventListener("click", () => {
    localStorage.setItem("theme", document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    applyTheme();
  });
});
