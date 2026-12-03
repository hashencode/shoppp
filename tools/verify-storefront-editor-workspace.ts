import { chromium, expect, type Locator } from "@playwright/test";
import { mkdir, mkdtemp } from "node:fs/promises";
import { resolve } from "node:path";
import { ADMIN_PERMISSION_KEYS, adminSessionSchema, type ThemeOverride } from "../packages/contracts/src";
import worker from "../apps/admin/worker/index";
import { editorContext, editorRelease } from "../apps/storefront/tests/fixtures/editor-context";

// The production Admin and Vue bundles execute unchanged; only local API transport is a fixture.
const root = resolve(import.meta.dir, "../apps/admin/dist");
const screenshotRoot = resolve(import.meta.dir, "../.artifacts/screenshots");
await mkdir(screenshotRoot, { recursive: true });
const screenshots = await mkdtemp(resolve(screenshotRoot, new Date().toISOString().slice(0, 10) + "-editor-workspace-"));
let draft = { ...structuredClone(editorContext.draft), overrides: [] as ThemeOverride[] };
// Old drafts can contain per-page layout settings that the merchant editor no longer exposes.
draft.overrides = editorContext.package.presets[0]!.templates.map((template) => ({
  templateId: template.id,
  presetId: draft.presetId,
  schemaVersion: draft.configurationSchemaVersion,
  operations: [{ kind: "set-theme-styles", styles: { spacing: 24, buttonRadius: 12 } }],
}));
const campaignImage = {
  key: "catalog/fixture/campaign.png",
  src: "/media/catalog/fixture/campaign.png",
  alt: "Summer campaign",
  width: 900,
  height: 900,
};
let imageAvailable = false;
const writes: Array<{ path: string; body: unknown }> = [];
const library: string[] = [];
let copied: typeof draft | null = null;
let removed = false;
const unexpected: string[] = [];
const session = adminSessionSchema.parse({
  principalKind: "human",
  identityId: "fixture-editor",
  email: "editor@example.test",
  displayName: "Editor fixture",
  environment: "test",
  permissions: [...ADMIN_PERMISSION_KEYS],
  role: {
    id: "role-editor",
    key: "admin",
    name: "Editor",
    enabled: true,
    protected: true,
    system: true,
    version: 1,
  },
});
const release = {
  id: editorRelease.releaseId,
  status: "private-preview",
  environment: "staging",
  approvedAt: editorRelease.generatedAt,
  products: editorRelease.products,
  collections: editorRelease.collections,
  destinations: [],
  menus: [],
};
const api = async (request: Request) => {
  const path = new URL(request.url).pathname;
  const json = (data: unknown) => Response.json({ data });
  if (path === "/admin/storefront-experiences/media") {
    // The image arrived in the library after the canvas first read the store.
    imageAvailable = true;
    return Response.json({ data: [campaignImage], meta: { page: 1, pageSize: 12, total: 1 } });
  }
  if (path === "/admin/session") return json(session);
  if (path === "/admin/settings/store-identity") return json(null);
  if (path === "/admin/storefront-experiences/themes")
    return json([
      {
        ...editorContext.package.manifest,
        presets: editorContext.package.presets.map((preset) => preset.id),
        presetDefinitions: editorContext.package.presets,
      },
    ]);
  if (path === "/admin/storefront-experiences/drafts")
    return json([...(removed ? [] : [draft]), ...(copied ? [copied] : [])]);
  if (path === "/admin/storefront-publications")
    return json({ active: { publication: null, verification: "none" }, publications: [] });
  if (path.endsWith("/library-actions")) {
    const body = (await request.json()) as {
      kind: "rename" | "copy" | "remove";
      name?: string;
      expectedVersion: number;
    };
    if (body.expectedVersion !== draft.version)
      return Response.json(
        { error: { code: "storefront_experience_draft_conflict" } },
        { status: 409 },
      );
    library.push(body.kind);
    if (body.kind === "rename") {
      draft = { ...draft, name: body.name!, version: draft.version + 1 };
      return json(draft);
    }
    if (body.kind === "copy") {
      copied = {
        ...structuredClone(draft),
        id: "draft-editor-copy",
        name: body.name!,
        version: 1,
        experienceId: "storefront-editor-copy",
      };
      return json(copied);
    }
    removed = true;
    return json({ id: draft.id, removedAt: "2026-10-31T00:00:00.000Z" });
  }
  if (path === `/admin/storefront-experiences/drafts/${draft.id}` && request.method === "GET")
    return json(draft);
  if (path.endsWith("/editor-definition"))
    return json({ draft, package: editorContext.package, upgradeTargets: [] });
  if (path.endsWith("/operator-run") || path.endsWith("/preview-context")) return json(null);
  if (path === "/admin/storefront-experiences/catalog-releases") return json([release]);
  if (path.endsWith("/publication-context"))
    return json({
      environment: "staging",
      approval: null,
      active: { publication: null, verification: "none", checkedAt: draft.createdAt },
      publications: [],
    });
  if (path === `/admin/storefront-editor/sessions/${editorContext.id}`)
    return json({ ...editorContext, draft, release: { ...editorContext.release, themeMedia: imageAvailable ? [campaignImage] : [] }, dataSource: "store" });
  if (path.endsWith("/editor-sessions")) {
    expect(await request.json()).toEqual({});
    return json({
      id: editorContext.id,
      nonce: editorContext.nonce,
      expiresAt: editorContext.expiresAt,
      catalogReleaseId: null,
      store: {
        resources: [
          ...release.products.map(({ id, name, slug }) => ({ id, kind: "product", label: name, path: `/products/${slug}` })),
          ...release.collections.map(({ id, name, slug }) => ({ id, kind: "collection", label: name, path: `/collections/${slug}` })),
        ],
        menus: [],
        hasStoreIdentity: true,
      },
    });
  }
  if (path === `/admin/storefront-experiences/drafts/${draft.id}` && request.method === "PUT") {
    const body = (await request.json()) as {
      overrides: typeof draft.overrides;
      bindings: typeof draft.bindings;
      expectedVersion: number;
    };
    if (body.expectedVersion !== draft.version)
      return Response.json(
        { error: { code: "storefront_experience_draft_conflict" } },
        { status: 409 },
      );
    writes.push({ path, body });
    draft = {
      ...draft,
      overrides: body.overrides,
      bindings: body.bindings,
      version: draft.version + 1,
    };
    return json(draft);
  }
  if (path.endsWith("/resources")) {
    const kind = new URL(request.url).searchParams.get('kind');
    const items = kind === 'product' ? release.products : release.collections;
    return Response.json({ data: items.map(item => ({ ...item, kind, path: `/${kind === 'product' ? 'products' : 'collections'}/${item.slug}` })), page: 1, pageSize: 12, total: items.length });
  }
  unexpected.push(`${request.method} ${path}`);
  return Response.json({ error: { code: "not_found" } }, { status: 404 });
};
const server = Bun.serve({
  port: 0,
  fetch: (request) =>
    worker.fetch(request, {
      ADMIN_HOSTNAME: new URL(request.url).hostname,
      API: { fetch: api },
      ASSETS: {
        fetch: async (request) => {
          let path = new URL(request.url).pathname;
          if (path === campaignImage.src)
            return new Response(Bun.file(resolve(import.meta.dir, "../apps/storefront/app/themes/fashion-store/assets/hero/fashion-store-decor-hero-02-product.png")));
          if (path.endsWith("/")) path += "index.html";
          let file = Bun.file(resolve(root, `.${path}`));
          if (!(await file.exists())) file = Bun.file(resolve(root, "index.html"));
          return new Response(file);
        },
      },
    }),
});
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    locale: "en-US",
  });
  page.setDefaultTimeout(15_000);
  const errors: string[] = [];
  const choose = async (name: string, value: string) => {
    const picker = page.locator('.theme-editor-page-trigger');
    if (['Page template', 'Preview object'].includes(name) && await picker.getAttribute('aria-expanded') !== 'true')
      await picker.click();
    const control = page.getByRole('combobox', { name, exact: true });
    await control.click();
    const id = await control.getAttribute('aria-controls');
    if (!id) throw new Error(`Missing popup owner for ${name}`);
    const popup = page.locator('.ant-select-dropdown').filter({ has: page.locator(`[id="${id}"]`) });
    await popup.locator('.ant-select-item-option-content').getByText(value, { exact: true }).click();
  };
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") console.error("Browser:", message.text());
  });
  await page.addInitScript(() => localStorage.setItem("shoppp.admin.locale", "en-US"));
  await page.route("https://**", (route) => route.abort());
  const url = `http://127.0.0.1:${server.port}/storefront/themes/${draft.id}?from=setup-guide`;
  await page.goto(url);
  await expect(page).toHaveURL(url.replace("/storefront/themes/", "/storefront/editor/"));
  const frame = page.frameLocator('iframe[title="Design preview"]');
  const initial = String(
    editorContext.package.presets[0]!.templates[0]!.sections[0]!.blocks[0]!.settings.title,
  );
  await frame.getByText(initial, { exact: true }).first().waitFor({ timeout: 30_000 });
  const canvas = page.locator(".theme-editor-device");
  const initialWidth = (await canvas.boundingBox())!.width;
  const backToSections = page.getByRole("button", { name: "Back to section list", exact: true });
  const pagePicker = page.locator('.theme-editor-page-trigger');
  await pagePicker.click();
  await expect(page.getByRole('combobox', { name: 'Page template' })).toBeVisible();
  await frame.getByText(initial, { exact: true }).first().click();
  await expect(pagePicker).toHaveAttribute('aria-expanded', 'false');
  await expect(backToSections).toBeVisible();
  expect((await canvas.boundingBox())!.width).toBe(initialWidth);
  const title = page.getByRole("textbox", { name: /^Title$/ });
  const samples: number[] = [];
  for (let index = 0; index < 10; index++) {
    const text = index === 9 ? "Autumn locally verified" : `Warm local edit ${index}`;
    const start = performance.now();
    await title.fill(text);
    await frame.getByText(text, { exact: true }).first().waitFor();
    samples.push(performance.now() - start);
  }
  const p95Ms = [...samples].sort((a, b) => a - b)[Math.ceil(samples.length * 0.95) - 1]!;
  if (p95Ms > 300)
    throw new Error(`Warm workspace editing exceeded its 300ms p95 target: ${p95Ms}`);
  await frame.getByText("Autumn locally verified", { exact: true }).first().click();
  await page.keyboard.press("Control+z");
  await expect(title).toHaveValue(initial);
  await frame.getByText(initial, { exact: true }).first().waitFor();
  await page.keyboard.press("Control+y");
  await expect(title).toHaveValue("Autumn locally verified");
  const image = frame.locator('.fashion-store-decor-hero__product').first();
  await page.getByRole('button', { name: 'Change Campaign image' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Select Summer campaign' }).click();
  const useImage = page.getByRole('dialog').getByRole('button', { name: 'Use this image' });
  await expect(image).not.toHaveAttribute('src', campaignImage.src);
  await page.getByRole('dialog').getByRole('button', {name:'Cancel', exact:true}).click();
  await expect(image).not.toHaveAttribute('src', campaignImage.src);
  await page.getByRole('button', { name: 'Change Campaign image' }).click();
  await expect(useImage).toBeDisabled();
  await page.getByRole('dialog').getByRole('button', {name:'Select Summer campaign'}).click();
  await useImage.click();
  await expect(image).toHaveAttribute('src', campaignImage.src);
  await page.getByRole('textbox', {name: 'Button text'}).fill('Shop summer');
  await choose('Destination', editorRelease.collections[0]!.name);
  const cta = frame.locator('[data-hero-layer="cta"]').first();
  await expect(cta).toHaveText('Shop summer');
  await expect(cta).toHaveAttribute('href', '/collections/' + editorRelease.collections[0]!.slug);
  await backToSections.click();
  const blockAction = async (label: string, action: string, index = 0) => {
    await page.getByRole('button', {name: 'Actions for ' + label, exact: true}).nth(index).click();
    const menu = page.getByRole('menu');
    await expect(menu).toHaveCount(1);
    await menu.getByRole('menuitem', { name: action, exact: true }).click();
    await expect(menu).toHaveCount(0);
  };
  const sectionOrder = () =>
    page.locator('[data-region-id^="fashion-store-home"]').evaluateAll((rows) =>
      rows.map((row) => row.getAttribute("data-region-id"))
    );
  const featuredId = "fashion-store-home-featured-products";
  const categories = "fashion-store-home-categories";
  const originalSections = await sectionOrder();
  expect(originalSections.indexOf(featuredId)).toBeGreaterThan(originalSections.indexOf(categories));
  const drag = async (source: Locator, destination: Locator) => {
    const handle = await source.locator('.theme-editor-drag-handle').boundingBox();
    const target = await destination.boundingBox();
    if (!handle || !target) throw new Error('Missing drag targets');
    await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, {steps: 12});
    await page.mouse.up();
  };

  await drag(page.locator(`[data-region-id="${featuredId}"]`), page.locator(`[data-region-id="${categories}"]`));
  const movedSections = originalSections.filter((id) => id !== featuredId);
  movedSections.splice(movedSections.indexOf(categories), 0, featuredId);
  await expect.poll(sectionOrder).toEqual(movedSections);
  const firstSlide = page.locator('[data-region-id="hero-slide-1"]');
  const secondSlide = page.locator('[data-region-id="hero-slide-2"]');
  await drag(firstSlide, secondSlide);
  const slideOrder = () => page.locator('[data-region-id^="hero-slide-"]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-region-id')));
  await expect.poll(slideOrder).toEqual(['hero-slide-2', 'hero-slide-1', 'hero-slide-3']);
  // PointerSensor suppresses the trailing click for 50 ms after a drop.
  await page.getByRole("button", { name: "Save design", exact: true }).click({ delay: 100 });
  await expect(page.getByRole("button", { name: "Save design", exact: true })).toBeDisabled();
  if (writes.length !== 1)
    throw new Error(`Expected one whole-document save, received ${writes.length}`);
  await page.reload();
  await expect.poll(sectionOrder).toEqual(movedSections);
  await expect.poll(slideOrder).toEqual(['hero-slide-2', 'hero-slide-1', 'hero-slide-3']);
  await firstSlide.getByRole('button', { name: /^Actions for / }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /^Move (up|down)$/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  const handle = firstSlide.getByRole('button', { name: /^Reorder / });
  await handle.press('Space');
  await expect(page.locator('.theme-editor-drag-label')).toBeVisible();
  // Allow the keyboard sensor to measure rows before the first arrow key.
  await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await page.keyboard.press('ArrowUp');
  await expect(secondSlide).toHaveAttribute('data-insert', 'before');
  await page.keyboard.press('Space');
  await expect.poll(slideOrder).toEqual(['hero-slide-1', 'hero-slide-2', 'hero-slide-3']);
  await firstSlide.locator('.theme-editor-row-name').click();
  await expect(page.getByRole("textbox", { name: /^Title$/ })).toHaveValue(
    "Autumn locally verified",
  );
  await expect(image).toHaveAttribute('src', campaignImage.src);
  await expect(cta).toHaveText('Shop summer');
  await expect(cta).toHaveAttribute('href', '/collections/' + editorRelease.collections[0]!.slug);
  const category = editorContext.package.presets[0]!.templates[0]!.sections.find(section => section.type === 'fashion-store.categories')!.blocks[0]!;
  await frame.locator(`[data-editor-instance="${category.id}"]`).click();
  await expect(page.locator('.theme-editor-inspector').getByRole('heading', { name: 'Category', exact: true })).toBeVisible();
  await backToSections.click();
  const products = page
    .locator(".theme-editor-structure .theme-editor-row-name")
    .filter({ hasText: /^Best sellers$/ });
  const productCount = await products.count();
  await blockAction("Best sellers", "Duplicate");
  await expect(products).toHaveCount(productCount + 1);
  await blockAction("Best sellers", "Remove", 1);
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await expect(products).toHaveCount(productCount);
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(products).toHaveCount(productCount + 1);
  await page.getByRole("tab", { name: "Theme styles", exact: true }).click();
  const color = page.getByRole('button', { name: 'Brand color', exact: true });
  await color.click();
  await page.locator('.ant-color-picker-presets-color').first().click();
  await color.click();
  await expect
    .poll(() =>
      frame
        .locator("html")
        .evaluate((node) => getComputedStyle(node).getPropertyValue("--base-color")),
    )
    .toBe("#1b3250");
  await choose('Font', 'Outfit');
  await expect
    .poll(() =>
      frame
        .locator("h1,h2")
        .first()
        .evaluate((node) => getComputedStyle(node).fontFamily),
    )
    .toContain("Outfit");
  await expect(page.getByRole('spinbutton', { name: 'Section spacing', exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Save design", exact: true }).click();
  await expect.poll(() => writes.length).toBe(2);
  await expect(page.getByRole("button", { name: "Save design", exact: true })).toBeDisabled();
  await page.reload();
  await frame.getByText("Autumn locally verified", { exact: true }).first().waitFor();
  await expect(products).toHaveCount(productCount + 1);
  await expect
    .poll(() =>
      frame
        .locator("html")
        .evaluate((node) => getComputedStyle(node).getPropertyValue("--base-color")),
    )
    .toBe("#1b3250");
  await choose('Page template', 'Product');
  await choose('Preview object', editorRelease.products[0]!.name);
  await expect.poll(() => frame.locator('html').evaluate(node => getComputedStyle(node).getPropertyValue('--base-color'))).toBe('#1b3250');
  await expect.poll(() => frame.locator('.site-shell main>section+section').first().evaluate(node => getComputedStyle(node).marginTop)).toBe('24px');
  await choose('Page template', 'Home');
  for (const pageType of ['cart', 'checkout'] as const) {
    await choose('Page template', pageType === 'cart' ? 'Cart' : 'Checkout');
    const target = editorContext.package.presets[0]!.templates.find(template => template.pageType === pageType)!;
    await frame.locator(`[data-editor-instance="${target.sections[0]!.id}"]`).waitFor({ state: 'attached' });
  }
  await choose('Page template', 'Home');
  const widths = [1024, 1280, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
      throw new Error(`Workspace overflows at ${width}px`);
    const frameWidth = (await canvas.boundingBox())!.width;
    expect(frameWidth).toBe(width - 300 - 24);
    await frame.getByText('Autumn locally verified', {exact:true}).first().click();
    await expect(title).toHaveValue('Autumn locally verified');
    const inspector = page.locator('.theme-editor-inspector');
    await expect(inspector.getByRole('heading')).toHaveText('Autumn locally verified');
    expect((await inspector.boundingBox())?.width).toBe(300);
    expect((await canvas.boundingBox())?.width).toBe(frameWidth);
    await backToSections.click();
    await expect(inspector).toHaveCount(0);
    await page.screenshot({ path: resolve(screenshots, `workspace-${width}.png`), fullPage: true });
  }
  // The operator uses a desktop window to inspect each storefront device.
  for (const [name, width] of [['Mobile', 390], ['Tablet', 768], ['Desktop', 1440 - 300 - 24]] as const) {
    await page.locator('.theme-editor-view-controls').getByTitle(name, { exact: true }).click();
    await expect(page.getByRole('radio', { name, exact: true })).toBeChecked();
    await expect.poll(async () => (await canvas.boundingBox())?.width).toBe(width);
  }
  const renameRegion = async (current: string, next: string) => {
    await blockAction(current, 'Rename');
    const dialog = page.getByRole('dialog', { name: 'Rename', exact: true });
    await dialog.getByLabel('Name in editor').fill(next);
    await dialog.getByRole('button', { name: 'OK', exact: true }).click();
  };
  const addSection = page.getByRole('button', { name: 'Add section', exact: true });
  await addSection.click();
  const picker = page.getByRole('dialog', { name: 'Add section', exact: true });
  await picker.getByRole('tab', { name: 'Products and collections' }).click();
  const featured = picker.getByRole('button', { name: 'Featured products', exact: true });
  await expect.poll(() => featured.locator('img').evaluate((el) => el instanceof HTMLImageElement && el.naturalWidth || 0)).toBeGreaterThan(0);
  await expect(picker.getByRole('button', { name: 'Hero', exact: true })).toHaveCount(0);
  await featured.click();
  await expect(page.locator('.theme-editor-inspector h2')).toHaveText('Featured products');
  await backToSections.click();
  await renameRegion('Hero', 'Campaign carousel');
  await renameRegion('Autumn locally verified', 'First campaign slide');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(firstSlide.locator('.theme-editor-row-name')).toHaveText('Autumn locally verified');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  const publicTitle = frame.getByText('Autumn locally verified', { exact: true }).first();
  await publicTitle.hover();
  const hoverName = frame.locator('.storefront-editor-hover-label');
  await expect(hoverName).toHaveText('First campaign slide');
  await expect(frame.locator('.storefront-editor-hover:visible')).toHaveAttribute('data-region-id', 'hero-slide-1');
  await publicTitle.click();
  await expect(page.locator('.theme-editor-inspector h2')).toHaveText('First campaign slide');
  await expect(title).toHaveValue('Autumn locally verified');
  await backToSections.click();
  await choose('Page template', 'Cart');
  await expect(addSection).toHaveCount(0);
  await renameRegion('Cart', 'Cart layout');
  const cartContent = frame.locator('.storefront-editor-region main').first();
  await cartContent.hover();
  await expect(hoverName).toHaveText('Cart layout');
  await page.getByRole('button', { name: 'Save design', exact: true }).click();
  await expect.poll(() => writes.length).toBe(3);
  await page.reload();
  await expect(firstSlide.locator('.theme-editor-row-name')).toHaveText('First campaign slide');
  await expect(page.getByRole('button', { name: 'Actions for Campaign carousel' })).toBeVisible();
  await expect(page.locator('.theme-editor-row-name').filter({hasText: /^Featured products$/})).toHaveCount(2);
  await choose('Page template', 'Cart');
  await expect(page.getByRole('button', { name: 'Actions for Cart layout' })).toBeVisible();
  await page.getByRole("button", { name: "Design options" }).click();
  const options = page.getByRole("dialog", { name: "Design options" });
  await options.getByRole("button", { name: "Rename", exact: true }).click();
  await page.getByRole("textbox", { name: "Draft name", exact: true }).fill("Renamed autumn");
  await page.getByRole("dialog").getByRole("button", { name: "OK", exact: true }).click();
  await expect(options).toHaveAccessibleName("Design options · Renamed autumn");
  await expect(page.locator(".theme-editor-name h1")).toHaveText("Storefront design");
  await options.getByRole("button", { name: "Duplicate", exact: true }).click();
  await page.getByRole("textbox", { name: "Draft name", exact: true }).fill("Autumn copy");
  await page.getByRole("dialog").getByRole("button", { name: "OK", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open copied draft", exact: true })).toBeVisible();
  await options.getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Store design", exact: true })).toBeVisible();
  if (!page.url().endsWith("/storefront/themes?from=setup-guide"))
    throw new Error("The setup guide handoff was lost.");
  if (errors.length || unexpected.length) throw new Error(JSON.stringify({ errors, unexpected }));
  console.log(
    JSON.stringify(
      {
        screenshots,
        actualAdminBundle: true,
        actualVueBundle: true,
        sectionPickerRenameHoverReopen: true,
        clickSelection: true,
        editUndoRedoSaveReopen: true,
        duplicateRemoveUndoSection: true,
        persistedStructureAndStyles: true,
        sectionOrderAfterReload: movedSections,
        warmSamples: samples.length,
        p95Ms,
        widths,
        writes: writes.length,
        library,
        guideReturn: true,
        unexpected,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
} catch (error) {
  const page = browser.contexts()[0]?.pages()[0];
  console.error(
    JSON.stringify({
      unexpected,
      url: page?.url(),
      body: await page?.locator("body").innerText(),
      frames: await Promise.all(
        page
          ?.frames()
          .map(async (frame) => ({
            url: frame.url(),
            body: await frame.locator("body").innerText(),
          })) ?? [],
      ),
    }),
  );
  if (page) {
    await page.screenshot({ path: resolve(screenshots, "workspace-failure.png") });
  }
  throw error;
} finally {
  await browser.close();
  server.stop(true);
}
