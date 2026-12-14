(() => {
  if (location.protocol === "file:") {
    document.querySelector(".brand").href = "https://cdop.rethinkcarbon.co.uk/";
  }
  const left = document.getElementById("first");
  const right = document.getElementById("second");
  const rows = document.querySelectorAll(".compare tr");
  function compare() {
    for (const row of rows) {
      for (const cell of row.querySelectorAll("[data-key]")) cell.hidden = true;
      for (const choice of [left, right]) {
        const cell = row.querySelector('[data-key="' + choice.value + '"]');
        row.append(cell);
        cell.hidden = false;
      }
    }
    for (const [a, b] of [
      [left, right],
      [right, left],
    ]) {
      for (const option of a.options) option.disabled = option.value === b.value;
    }
  }
  for (const select of [left, right]) select.addEventListener("change", compare);
  compare();
})();
