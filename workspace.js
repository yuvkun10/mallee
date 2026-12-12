// Select our isolated, in-memory project instead of the upstream fixture chooser.
const entry = new URL(location.href);
entry.searchParams.set("preview-fixture", "local");
history.replaceState(null, "", entry);
document.addEventListener("DOMContentLoaded", () => {
  const intro = document.querySelector("#opening");
  const root = document.querySelector("#root");
  const watch = new MutationObserver(ready);
  const timeout = setTimeout(() => {
    intro.querySelector("span").textContent =
      "Workspace taking longer than expected.";
    intro.querySelector("a").hidden = false;
  }, 12000);
  function ready() {
    if (!root.querySelector('button, [role="dialog"], [role="alert"]')) return;
    clearTimeout(timeout);
    watch.disconnect();
    intro.remove();
    const clean = new URL(location.href);
    clean.searchParams.delete("preview-fixture");
    history.replaceState(null, "", clean);
  }
  watch.observe(root, { childList: true, subtree: true });
  ready();
});
