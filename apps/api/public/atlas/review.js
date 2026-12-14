// Keep the review usable directly from disk, including the saved comparison.
if (location.protocol === "file:") {
  for (const link of document.querySelectorAll('a[href^="/"]')) {
    link.href = new URL(link.getAttribute("href"), document.body.dataset.hostedDemo);
  }
}

const steps = [...document.querySelectorAll(".steps a")];
const panels = steps.map((link) => document.querySelector(link.hash));
const previous = document.querySelector("#previous");
const forward = document.querySelector("#forward");
let current;

function showStep() {
  current = Math.max(
    0,
    steps.findIndex((link) => link.hash === location.hash),
  );
  steps.forEach((link, i) => {
    if (i === current) link.setAttribute("aria-current", "step");
    else link.removeAttribute("aria-current");
    panels[i].hidden = i !== current;
  });
  const next = steps[(current + 1) % steps.length];
  forward.href = next.hash;
  forward.textContent = current === steps.length - 1 ? "Start again ↺" : next.textContent + " →";
  previous.hidden = current === 0;
  previous.href = steps[Math.max(0, current - 1)].hash;
  document.querySelector("#position").textContent = current + 1 + " / " + steps.length;
  document.querySelector("footer").hidden = false;
  document.title = steps[current].textContent + " · CDOP v3 walkthrough";
  if (location.hash) {
    const heading = panels[current].querySelector("h1");
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", showStep);
window.addEventListener("keydown", (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return;
  if (event.key === "ArrowRight" && current < steps.length - 1) forward.click();
  if (event.key === "ArrowLeft" && current > 0) previous.click();
});
showStep();
