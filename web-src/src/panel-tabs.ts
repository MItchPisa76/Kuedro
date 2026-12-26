// The tabs of a panel: each button with data-tab="id" opens that part of it and closes the others; a second tap closes it too,
// to leave the figure in sight on a phone.
export function panelTabs(bar: HTMLElement): void {
  const tabs = [...bar.querySelectorAll<HTMLButtonElement>("[data-tab]")], partOf = (b: HTMLElement) => document.getElementById(b.dataset.tab!)!;
  const show = (open: HTMLElement | null) => {
    for (const b of tabs) {
      partOf(b).hidden = b !== open;
      b.classList.toggle("on", b === open);
      b.setAttribute("aria-expanded", String(b === open));
    }
  };
  for (const b of tabs) b.addEventListener("click", () => show(partOf(b).hidden ? b : null));
  show(tabs.find((b) => !partOf(b).hidden) ?? null);
}
