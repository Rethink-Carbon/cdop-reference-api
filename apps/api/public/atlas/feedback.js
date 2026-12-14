// The radio filters also work without JS. Keep a shared link in sync with the chosen view.
if (location.protocol === "file:")
  document.querySelector("#home").href = document.body.dataset.hostedDemo;
const filters = Array.from(document.querySelectorAll('input[name="status"]'));
function followLink() {
  const hash = location.hash.slice(1);
  const projects =
    hash === "projects" || Boolean(document.getElementById(hash)?.closest("#projects"));
  for (const link of document.querySelectorAll(".switch a")) {
    if ((link.hash === "#projects") === projects) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (projects) {
    if (hash === "projects") window.scrollTo(0, 0);
    return;
  }
  const filter = filters.find((input) => input.id.toLowerCase() === hash);
  if (filter || !hash) {
    (filter ?? filters[0]).checked = true;
    if (filter) window.scrollTo(0, 0);
    return;
  }
  if (hash === "list") {
    document.querySelector(".index").open = true;
    // A shared link should reopen the active filter even after returning to the list.
    const selected = filters.find((input) => input.checked);
    history.replaceState(null, "", "#" + selected.id.toLowerCase());
    return;
  }
  const item = document.getElementById(hash);
  if (item?.matches("article") && !item.getClientRects().length) {
    filters[0].checked = true;
    item.scrollIntoView();
  }
}
for (const filter of filters) {
  filter.addEventListener("change", () => {
    history.replaceState(null, "", "#" + filter.id.toLowerCase());
  });
}
window.addEventListener("hashchange", followLink);
followLink();
