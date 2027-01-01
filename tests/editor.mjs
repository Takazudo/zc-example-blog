import { chromium, expect } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { runtime, origin, temp, login } from "./runtime.mjs";
import { readyImages, routeImages } from "./images.mjs";

const receipts = new WeakMap();
const output = "test-results/editor";
await mkdir(output, { recursive: true });

const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
const detail =
  "/content?provider=content-filesystem&model=articles&entry=article-the-half-finished-list";
const title = (page) =>
  page.getByRole("textbox", { name: "Title", exact: true });
const save = (page) =>
  page.getByRole("button", { name: /^(Save draft|下書きを保存)$/ });
const open = async (page, path) => {
  await page.goto(origin + path, { waitUntil: "domcontentloaded" });
};
const capture = async (page, state) => {
  const locale = await page.evaluate(() => navigator.language);
  const name = page.viewportSize().width + "-" + locale + "-" + state;
  const images = await readyImages(page, receipts.get(page), {
    preview: state.startsWith("preview-"),
  });
  await page.screenshot({ path: output + "/" + name + ".png" });
  const measured = await page.evaluate(() => ({
    viewport: [innerWidth, innerHeight],
    browserLanguage: navigator.language,
    documentLanguage: document.documentElement.lang,
    headings: [...document.querySelectorAll("h1,h2")].map((h) => h.innerText),
    overflow: document.documentElement.scrollWidth - innerWidth,
    controls: [
      ...document.querySelectorAll("h1,h2,input,button,[role=dialog],textarea"),
    ]
      .filter((el) => el.getBoundingClientRect().width > 0)
      .map((el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        const {
          fontSize,
          fontFamily,
          lineHeight,
          padding,
          margin,
          outline,
          color,
        } = getComputedStyle(el);
        return {
          tag: el.tagName,
          focused: document.activeElement === el,
          x,
          y,
          width,
          height,
          fontSize,
          fontFamily,
          lineHeight,
          padding,
          margin,
          outline,
          color,
        };
      }),
  }));
  await writeFile(
    output + "/" + name + ".json",
    JSON.stringify({ ...measured, images }, null, 2),
  );
  expect(measured.overflow).toBe(0);
  console.log(
    name,
    await page.evaluate(() => ({
      width: innerWidth,
      overflow: document.documentElement.scrollWidth - innerWidth,
      focus: document.activeElement.tagName,
    })),
  );
};
const messages = {
  ja: {
    opening: "プロジェクトを開いています…",
    failure: "エディターを開けませんでした",
    alert: "エディターの一部を読み込めませんでした。接続を確認してから、もう一度お試しください。",
    retry: "再試行",
    saved: "下書き保存済み",
    drafts: "下書き",
    mine: "自分の入力内容",
    theirs: "別の場所で保存された内容",
    history: "履歴",
    compare: "比較",
    restore: "復元",
    compareName: /^第(\d+)版と比較$/,
    restoreName: (n) => `第${n}版を復元`,
    restored: (n) => `第${n}版の内容を新しい版として復元しました。`,
    close: "閉じる",
    actions: ["下書きを保存", "公開…", "公開", "同じ項目が別の場所でも変更されました"],
  },
  en: {
    opening: "Opening the project…",
    failure: "The editor could not be opened",
    alert: "Part of the editor did not load. Check your connection, then try again.",
    retry: "Try again",
    saved: "Draft saved",
    drafts: "Drafts",
    mine: "Your text",
    theirs: "Saved elsewhere",
    history: "History",
    compare: "Compare",
    restore: "Restore",
    compareName: /^Compare version (\d+)$/,
    restoreName: (n) => `Restore version ${n}`,
    restored: (n) => `Version ${n} is restored as a new version.`,
    close: "Close",
    actions: ["Save draft", "Publish…", "Publish", "Changed in two places"],
  },
};

// Hold one real editor chunk, observe the opening state and fail just this
// request. Retry must reach the installed editor with no test substitutions.
async function checkStartup(page, locale) {
  const labels = messages[locale];
  const pending = Promise.withResolvers();
  await page.route(origin + "/assets/bootstrap-*.js", async (route) => {
    await pending.promise;
    await route.abort("failed");
  }, { times: 1 });
  try {
    await open(page, detail);
    await expect(page.locator(".cms-opening h1")).toHaveText(labels.opening, { timeout: 30000 });
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator(".cms-opening .cms-message")).toHaveCSS("opacity", "1");
    await capture(page, "opening");
  } finally {
    pending.resolve();
  }
  await expect(page.locator(".cms-opening h1")).toHaveText(labels.failure, { timeout: 30000 });
  await expect(page.getByRole("alert")).toHaveText(labels.alert);
  const retry = page.getByRole("button", { name: labels.retry, exact: true });
  await page.keyboard.press("Tab");
  await expect(retry).toBeFocused();
  await capture(page, "retry");
  await page.keyboard.press("Enter");
  await title(page).waitFor();
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(title(page)).toHaveValue("The half-finished list");
}

async function checkHistory(page, labels) {
  await page.getByRole("button", { name: labels.history, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: labels.history, exact: true });
  const compare = dialog.getByRole("button", { name: labels.compareName }).first();
  await expect(compare).toHaveText(labels.compare, { timeout: 20000 });
  const compareName = await compare.getAttribute("aria-label");
  const revision = compareName.match(labels.compareName)[1];
  await compare.click();
  const changes = dialog.getByRole("table");
  await expect(changes).toContainText("A local draft for review");
  await expect(changes).toContainText("Saved in the second browser");
  const restoreName = labels.restoreName(revision);
  const restore = dialog.getByRole("button", { name: restoreName, exact: true });
  await expect(restore).toHaveText(labels.restore);
  await capture(page, "history");
  await restore.click();
  await dialog.getByText(labels.restored(revision), { exact: true }).waitFor();
  await capture(page, "restored");
  await dialog.getByRole("button", { name: labels.close, exact: true }).click();
  await open(page, detail);
  await expect(title(page)).toHaveValue("A local draft for review", { timeout: 30000 });
  return { compareName, restoreName, restored: labels.restored(revision) };
}

async function activate(page, button) {
  if (page.viewportSize().width !== 390) return button.click();
  // The native modal is above the narrow drawer's inert main region.
  for (let step = 0; step < 15; step++) {
    if (await button.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
}

async function exercise(width, locale) {
  const app = await runtime(await temp());
  const labels = messages[locale];
  const applied = [];
  let planned;
  let page;
  try {
    await app.setup();
    const cookie = await login(app);
    const make = async (cookie) => {
      const ctx = await browser.newContext({
        viewport: { width, height: width === 390 ? 844 : 900 },
        locale,
        colorScheme: "light",
      });
      await ctx.addCookies([
        {
          name: cookie.split("=")[0],
          value: cookie.slice(cookie.indexOf("=") + 1),
          url: origin,
          httpOnly: true,
          secure: true,
        },
      ]);
      const p = await ctx.newPage();
      p.setDefaultTimeout(35000);
      await ctx.route("**/*", async (route) => {
        const req = route.request(),
          url = new URL(req.url());
        if (url.origin !== origin) return route.abort();
        const headers = await req.allHeaders();
        delete headers.host;
        delete headers["content-length"];
        delete headers["accept-encoding"];
        const res = await app.admin(url.pathname + url.search, {
          method: req.method(),
          headers,
          body: req.postDataBuffer() ?? undefined,
        });
        if (url.pathname.endsWith("/publish/plan"))
          planned = (await res.clone().json()).digest;
        if (url.pathname.endsWith("/publish/apply"))
          applied.push(req.postDataJSON().digest);
        const out = Object.fromEntries(res.headers);
        delete out["content-length"];
        delete out["content-encoding"];
        return route.fulfill({
          status: res.status,
          headers: out,
          body: Buffer.from(await res.arrayBuffer()),
        });
      });
      receipts.set(p, await routeImages(ctx, app));
      return p;
    };
    page = await make(cookie);
    await open(page, "/team");
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await checkStartup(page, locale);
    const actions = [(await save(page).innerText()).trim()];
    if (width === 390)
      await page.getByRole("button", { name: "Open preview" }).click();
    for (const colorScheme of ["dark", "light"]) {
      await page.emulateMedia({ colorScheme });
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await capture(page, "preview-" + colorScheme);
    }
    if (width === 390)
      await page.getByRole("button", { name: "Back to CMS" }).click();
    await title(page).fill("");
    await capture(page, "empty-title");
    await title(page).fill("A long title for the next article ".repeat(10));
    await capture(page, "long-title");
    await title(page).fill("A local draft for review");
    await save(page).click();
    await page.getByText(labels.saved, { exact: true }).first().waitFor();
    await capture(page, "saved");
    if (width === 390)
      await page.getByRole("button", { name: /^(Open navigation|ナビゲーションを開く)$/ }).click();
    const draftList = page.locator(".cms-rail-foot");
    await expect(draftList).toContainText(labels.drafts);
    await draftList.click();
    const drafts = page.getByRole("dialog", { name: labels.drafts, exact: true });
    const publish = drafts.getByRole("button", { name: labels.actions[1], exact: true });
    actions.push((await publish.innerText()).trim());
    await capture(page, "drafts");
    await activate(page, publish);
    const review = page.getByRole("dialog", { name: /^(Publish|公開)$/ });
    const apply = review.getByRole("button", { name: /^(Publish|公開)$/ });
    await expect(apply).toBeEnabled({ timeout: 15000 });
    actions.push((await apply.innerText()).trim());
    await capture(page, "review");
    const article = async () => (await app.read("/articles/the-half-finished-list")).text();
    expect(applied).toEqual([]);
    expect(await article()).not.toContain("A local draft for review");
    expect(planned).toMatch(/^[0-9a-f]{64}$/);
    const reviewed = planned;
    await activate(page, apply);
    await expect(review).toBeHidden({ timeout: 30000 });
    expect(applied).toEqual([reviewed]);
    expect(await article()).toContain("A local draft for review");
    const collapse = page.getByRole("button", { name: /^(Collapse sidebar|サイドバーを閉じる)$/ });
    if (width === 390 && (await collapse.isVisible())) await collapse.click();
    await title(page).fill("Unsaved in the first browser");
    const other = await make(cookie);
    await open(other, detail);
    await title(other).fill("Saved in the second browser");
    await save(other).click();
    await other.getByText(labels.saved, { exact: true }).first().waitFor();
    await save(page).click();
    await page.getByRole("dialog", { name: /^(Changed in two places|同じ項目が別の場所でも変更されました)$/ }).waitFor();
    const conflict = page.getByRole("dialog", { name: labels.actions[3], exact: true });
    await expect(conflict).toContainText(labels.mine);
    await expect(conflict).toContainText(labels.theirs);
    await capture(page, "conflict");
    actions.push((await conflict.locator("h2").innerText()).trim());
    const history = await checkHistory(other, labels);
    expect(applied).toEqual([reviewed]);
    const expected = labels.actions;
    const report = { width, locale, expected, actions, history, reviewed, applied };
    await writeFile(
      output + "/" + width + "-" + locale + "-controls.json",
      JSON.stringify(report, null, 2),
    );
    expect(actions).toEqual(expected);
    console.log("Verified editor controls", JSON.stringify(report));
    await open(other, "/content?provider=content-filesystem&model=articles");
    await other.getByRole("button", { name: /^Add entry/ }).click();
    await title(other).waitFor();
    await capture(other, "new");
    const invite = await app.admin("/projects/zc-example-blog/invite", {
      method: "POST",
      headers: {
        origin,
        cookie,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: "email=writer%40example.test",
    });
    expect(invite.status).toBe(303);
    const verified = await app.admin("/signin/verify", {
      method: "POST",
      headers: { origin, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: app.messages.at(-1).code }).toString(),
    });
    const member = await make(
      verified.headers.get("set-cookie").split(";")[0],
    );
    const denial = await member.goto(
      origin + "/projects/zc-example-blog/members",
    );
    expect(denial.status()).toBe(403);
    await capture(member, "permission-denied");
    const guest = await make("invalid=invalid");
    await open(guest, "/signin?sent=1");
    await guest.locator("input[name=code]").fill("invalid");
    await guest.locator('form[action="/signin/verify"] button').click();
    await guest.locator("[autofocus]").waitFor();
    await capture(guest, "error");
  } catch (error) {
    if (page) console.log((await page.locator("body").innerText()).slice(0, 500));
    throw error;
  } finally {
    for (const context of browser.contexts()) await context.close();
    await app.close();
  }
}
try {
  for (const locale of ["ja", "en"])
    for (const width of [390, 1440]) await exercise(width, locale);
} finally {
  await browser.close();
}
