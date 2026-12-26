// The bar at the top of a case study. On a phone its links scroll sideways: this brings the link to the page
// being read into the row, where it can be seen.

export function initSitebar(bar) {
  const list = bar.querySelector(".sitebar__links");
  const page = list?.querySelector('a[aria-current="page"]');
  if (!page) return;
  const row = list.getBoundingClientRect();
  const box = page.getBoundingClientRect();
  if (box.right > row.right - 28) list.scrollLeft += box.right - row.right + 28;
}
