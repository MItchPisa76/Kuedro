import { check, open, section } from "./harness.mjs";

section("tastiera", "Desktop: comandi da tastiera", async () => {
  let ctx, page;
  // Desktop: keyboard controls select, move, rotate and release a piece.
  ({ ctx, page } = await open({ viewport: { width: 1280, height: 800 } }));
  await page.click("#goalClose");
  await (await page.$$("#tray .card"))[5].click();
  for (const k of ["ArrowRight", "a", "r"]) await page.keyboard.press(k);
  check(!(await page.getAttribute("#controls", "class")).includes("hidden"), "desktop: a piece is selected and the controls show");
  await page.keyboard.press("Escape");
  await ctx.close();
});
