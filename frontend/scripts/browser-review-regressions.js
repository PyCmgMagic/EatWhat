// Run with playwright-cli run-code --filename frontend/scripts/browser-review-regressions.js.
// All writes use an isolated demo context; business and external requests are blocked.
async (page) => {
  const base = new URL(page.url()).origin;
  const checks = [];
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  for (const reducedMotion of ["no-preference", "reduce"]) {
    const context = await page.context().browser().newContext({
      viewport: { width: 390, height: 844 }, reducedMotion,
    });
    await context.route(url => url.origin !== base || url.pathname.startsWith("/api/"), route => route.abort());
    const p = await context.newPage();
    try {
      await p.goto(base + "/?demo=1#/foods/1/edit");
      await p.getByRole("radio", { name: "芒果", exact: true }).click();
      await p.getByRole("button", { name: "编辑第 1 张照片", exact: true }).click();
      await p.getByRole("dialog").waitFor();
      await p.getByRole("button", { name: "关闭弹窗", exact: true }).click();
      await p.getByRole("dialog").waitFor({ state: "detached" });
      assert(new URL(p.url()).hash === "#/foods/1/edit", "Closing the preview submitted the dish edit");
      assert(await p.getByRole("radio", { name: "芒果", exact: true }).getAttribute("aria-checked") === "true", "Closing the preview discarded the edit");
      await p.getByRole("button", { name: "保存修改", exact: true }).click();
      await p.waitForURL(url => url.hash === "#/foods/1");
      checks.push({ reducedMotion, flow: "photo-preview-close-then-explicit-save" });

      await p.goto(base + "/?demo=1&persona=unverified#/");
      await p.getByRole("link", { name: "就它了", exact: true }).click();
      await p.getByRole("button", { name: "暂无评分 评分", exact: true }).click();
      await p.getByRole("button", { name: "打 4 分", exact: true }).click();
      await p.getByRole("dialog", { name: "先完成学生认证", exact: true }).waitFor();
      assert(await p.locator("dialog[open]").count() === 2, "The nested-dialog reproduction did not open both layers");
      await p.goBack();
      await p.waitForFunction(() => location.hash === "#/" && !document.querySelector("dialog[open]"));
      assert(await p.evaluate(() => document.documentElement.style.overflow !== "hidden"), "Browser back retained the modal scroll lock");
      checks.push({ reducedMotion, flow: "nested-dialog-browser-back" });

      for (const width of [1100, 1440]) {
        await p.setViewportSize({ width, height: 900 });
        const trigger = width < 1250
          ? p.getByRole("button", { name: "搜索菜品或店名", exact: true })
          : p.getByRole("combobox", { name: "搜索菜品或店名", exact: true });
        await trigger.click();
        await p.getByRole("dialog", { name: "搜索选项", exact: true }).waitFor();
        await p.keyboard.press("Escape");
        await p.getByRole("dialog", { name: "搜索选项", exact: true }).waitFor({ state: "detached" });
        assert(await trigger.evaluate(el => document.activeElement === el), `Search lost focus at ${width}px`);
        await trigger.click();
        await p.getByRole("dialog", { name: "搜索选项", exact: true }).waitFor();
        await p.keyboard.press("Escape");
        await p.getByRole("dialog", { name: "搜索选项", exact: true }).waitFor({ state: "detached" });
        checks.push({ reducedMotion, width, flow: "search-focus-and-reopen" });
      }

      await p.goto(base + "/?demo=1&persona=admin#/admin/consent-policies");
      await p.getByRole("heading", { name: "隐私政策与数据跨境说明", exact: true }).waitFor();
      for (const width of [320, 390]) {
        await p.setViewportSize({ width, height: 844 });
        for (const colorScheme of ["light", "dark"]) {
          await p.emulateMedia({ colorScheme, reducedMotion });
          const layout = await p.evaluate(() => {
            const title = document.querySelector(".admin-crumbs strong").getBoundingClientRect();
            const search = document.querySelector(".admin-jump").getBoundingClientRect();
            return { titleRight: title.right, searchLeft: search.left, width: innerWidth, scrollWidth: document.documentElement.scrollWidth };
          });
          assert(layout.titleRight <= layout.searchLeft && layout.scrollWidth <= width, "Admin title overlaps the search button");
          checks.push({ reducedMotion, width, colorScheme, flow: "admin-header" });
        }
      }
    } finally {
      await context.close();
    }
  }
  return checks;
}
