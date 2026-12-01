/**
 * Fills an empty local development store with demo content so admin pages and the storefront
 * editor can be checked with realistic data: store details, 13 products with photos, stock,
 * 3 collections, 2 pages, header and footer menus, reviews and orders.
 *
 *   bun run --cwd apps/admin dev        # in another terminal, keep it running
 *   bun tools/seed-local-demo-store.ts
 *
 * Local only. It talks to the Admin dev proxy on 127.0.0.1 and writes the local Wrangler D1 file;
 * it never reads staging or production settings. Everything the Admin can create goes through the
 * same Admin API the pages use. Only data the Admin cannot create yet (orders, shopper reviews,
 * the warehouse row and the publish step, which needs a storefront build hook locally) is written
 * directly to the local database.
 *
 * It refuses a store that already has products of its own. Each step skips what an earlier run
 * already created, so a run that stopped halfway can simply be repeated. To start over, stop the
 * dev server, delete `apps/api/.wrangler/state`, start the dev server again and rerun this script.
 */
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import sharp from "../apps/storefront/node_modules/sharp";

const root = resolve(import.meta.dir, "..");
const imageDirectory = join(root, "apps/storefront/app/themes/fashion-store/upstream/images");
const localD1Directory = join(root, "apps/api/.wrangler/state/v3/d1/miniflare-D1DatabaseObject");

for (const name of [".env.development.local", ".env.development"]) {
  try {
    process.loadEnvFile(join(root, name));
  } catch {
    // Optional file.
  }
}

const adminPort = process.env.ADMIN_DEV_PORT?.trim() || "3418";
const adminOrigin = `http://127.0.0.1:${adminPort}`;
const email = process.env.LOCAL_ADMIN_EMAIL?.trim();
const password = process.env.LOCAL_ADMIN_PASSWORD?.trim();
if (!email || !password) {
  throw new Error(
    "LOCAL_ADMIN_EMAIL and LOCAL_ADMIN_PASSWORD are required (see .env.development).",
  );
}

// ---------------------------------------------------------------------------------------------
// Demo content
// ---------------------------------------------------------------------------------------------

type DemoProduct = {
  key: string;
  name: string;
  description: string;
  category: string;
  images: string[];
  colors: string[];
  sizes: string[];
  price: number;
  compareAt?: number;
  stock: number[];
  draft?: boolean;
};

const SIZES = ["S", "M", "L"];
const products: DemoProduct[] = [
  {
    key: "textured-sweater",
    name: "Textured Sweater",
    description:
      "A soft, chunky-knit sweater with a relaxed fit. Made from a cotton and wool blend that keeps you warm without feeling heavy.",
    category: "Knitwear",
    images: ["demo-fashion-store-product-01.jpg"],
    colors: ["Blue"],
    sizes: SIZES,
    price: 18900,
    compareAt: 22000,
    stock: [12, 20, 8],
  },
  {
    key: "traveller-shirt",
    name: "Traveller Shirt",
    description:
      "A lightweight button-up shirt in breathable cotton. Packs flat and stays sharp, from the airport to dinner.",
    category: "Shirts",
    images: ["demo-fashion-store-product-02.jpg"],
    colors: ["White"],
    sizes: SIZES,
    price: 7900,
    stock: [15, 18, 10],
  },
  {
    key: "crewneck-sweatshirt",
    name: "Crewneck Sweatshirt",
    description:
      "A classic crewneck in brushed fleece with ribbed cuffs and hem. An everyday layer that only gets softer with washing.",
    category: "Sweatshirts",
    images: ["demo-fashion-store-product-03.jpg"],
    colors: ["Grey"],
    sizes: SIZES,
    price: 6500,
    stock: [3, 2, 0],
  },
  {
    key: "skinny-trousers",
    name: "Skinny Trousers",
    description:
      "Slim-cut stretch trousers with a mid rise and a clean front. Dress them up or down.",
    category: "Trousers",
    images: ["demo-fashion-store-product-04.jpg"],
    colors: ["Black"],
    sizes: SIZES,
    price: 8900,
    stock: [9, 14, 11],
  },
  {
    key: "sleeve-sweater",
    name: "Balloon Sleeve Sweater",
    description:
      "A fine-knit sweater with generous balloon sleeves and a cropped length. Pairs well with high-waisted trousers.",
    category: "Knitwear",
    images: ["demo-fashion-store-product-05.jpg"],
    colors: ["Cream"],
    sizes: SIZES,
    price: 9900,
    stock: [6, 7, 5],
  },
  {
    key: "pocket-sweatshirt",
    name: "Pocket Sweatshirt",
    description:
      "A boxy sweatshirt with a front patch pocket and dropped shoulders, cut from heavyweight organic cotton.",
    category: "Sweatshirts",
    images: ["demo-fashion-store-product-06.jpg"],
    colors: ["Green"],
    sizes: SIZES,
    price: 6900,
    stock: [10, 10, 10],
  },
  {
    key: "cotton-sweater",
    name: "Cotton Sweater",
    description:
      "A breathable cotton sweater with a fine rib. Light enough for spring evenings, warm enough for cool mornings.",
    category: "Knitwear",
    images: ["demo-fashion-store-product-07.jpg"],
    colors: ["Sand"],
    sizes: SIZES,
    price: 8500,
    stock: [4, 6, 2],
  },
  {
    key: "essential-tee",
    name: "Essential Tee",
    description: "A regular-fit T-shirt in a soft textured jersey. The one you reach for first.",
    category: "Tops",
    images: ["demo-fashion-store-product-08.jpg"],
    colors: ["White"],
    sizes: SIZES,
    price: 2900,
    stock: [30, 40, 25],
  },
  {
    key: "sequined-dress",
    name: "Sequined Midi Dress",
    description:
      "A midi dress covered in hand-sewn sequins, with a soft lining and a concealed back zip. Made for evenings out.",
    category: "Dresses",
    images: ["demo-fashion-store-product-09.jpg"],
    colors: ["Silver"],
    sizes: SIZES,
    price: 21900,
    stock: [2, 3, 1],
  },
  {
    key: "bermuda-shorts",
    name: "Bermuda Shorts",
    description: "Relaxed linen-blend shorts with a drawstring waist and side pockets.",
    category: "Shorts",
    images: ["demo-fashion-store-product-10.jpg"],
    colors: ["Khaki"],
    sizes: SIZES,
    price: 5500,
    compareAt: 6900,
    stock: [8, 12, 9],
  },
  {
    key: "linen-overshirt",
    name: "Linen Overshirt",
    description:
      "A loose overshirt in washed linen. Coming next season: this product is still a draft.",
    category: "Shirts",
    images: ["demo-fashion-store-product-11.jpg"],
    colors: ["Olive"],
    sizes: SIZES,
    price: 9500,
    stock: [0, 0, 0],
    draft: true,
  },
  {
    key: "relaxed-corduroy-shirt",
    name: "Relaxed Corduroy Shirt",
    description:
      "A relaxed shirt in fine-wale corduroy with two chest pockets. Wear it buttoned or open over a tee.",
    category: "Shirts",
    images: [
      "demo-fashion-store-product-12.jpg",
      "demo-fashion-store-product-detail-01.jpg",
      "demo-fashion-store-product-detail-02.jpg",
      "demo-fashion-store-product-detail-03.jpg",
    ],
    colors: ["Brown", "Navy"],
    sizes: SIZES,
    price: 11900,
    stock: [5, 9, 4, 7, 6, 0],
  },
];

/** The store logo has to be an image from a published product, so it rides on the gift card. */
const giftCard = {
  key: "gift-card",
  name: "Gift Card",
  description:
    "Not sure what to choose? Give a gift card and let them pick. Delivered by email, never expires.",
  images: ["demo-fashion-store-collections-01.jpg", "demo-fashion-store-logo-black.png"],
  amounts: [2500, 5000, 10000],
};

const collections = [
  {
    slug: "new-arrivals",
    name: "New Arrivals",
    description: "The latest pieces, just landed.",
    products: [
      "relaxed-corduroy-shirt",
      "sequined-dress",
      "textured-sweater",
      "traveller-shirt",
      "crewneck-sweatshirt",
    ],
  },
  {
    slug: "knitwear",
    name: "Knitwear",
    description: "Sweaters for every season.",
    products: ["textured-sweater", "sleeve-sweater", "cotton-sweater"],
  },
  {
    slug: "summer-edit",
    name: "Summer Edit",
    description: "Light layers for warm days.",
    products: ["essential-tee", "bermuda-shorts", "traveller-shirt", "sequined-dress"],
  },
];

const store = {
  name: "Lumen & Thread",
  tagline: "Everyday clothing, made to last.",
  seoDescription:
    "Lumen & Thread makes everyday clothing from natural fibres, designed to last for years.",
  supportEmail: "hello@lumen-thread.example",
  privacyEmail: "privacy@lumen-thread.example",
};

const shoppers = [
  {
    name: "Emma Wilson",
    email: "emma.wilson@example.com",
    city: "Portland",
    region: "OR",
    postal: "97205",
    line1: "120 SW Main St",
  },
  {
    name: "Liam Chen",
    email: "liam.chen@example.com",
    city: "Seattle",
    region: "WA",
    postal: "98101",
    line1: "455 Pine St",
  },
  {
    name: "Olivia Brown",
    email: "olivia.brown@example.com",
    city: "Austin",
    region: "TX",
    postal: "78701",
    line1: "88 Congress Ave",
  },
  {
    name: "Noah Garcia",
    email: "noah.garcia@example.com",
    city: "Denver",
    region: "CO",
    postal: "80202",
    line1: "1600 Wynkoop St",
  },
  {
    name: "Ava Martin",
    email: "ava.martin@example.com",
    city: "Boston",
    region: "MA",
    postal: "02108",
    line1: "30 Beacon St",
  },
  {
    name: "Lucas Kim",
    email: "lucas.kim@example.com",
    city: "Chicago",
    region: "IL",
    postal: "60601",
    line1: "200 E Randolph St",
  },
];

/**
 * How far each order got. Orders start as paid, confirmed and unfulfilled, like a real checkout;
 * the shipping steps after that are recorded as fulfilment events, and the database moves the
 * order status along. A cancelled order never had its payment captured.
 */
type OrderProgress = "unfulfilled" | "packed" | "shipped" | "delivered" | "canceled";
const FULFILMENT_STEPS = ["unfulfilled", "picking", "packed", "shipped", "delivered"] as const;
const orders: Array<{
  shopper: number;
  daysAgo: number;
  lines: Array<[string, number, number]>;
  progress: OrderProgress;
}> = [
  { shopper: 0, daysAgo: 0, lines: [["textured-sweater", 1, 1]], progress: "unfulfilled" },
  {
    shopper: 1,
    daysAgo: 1,
    lines: [
      ["essential-tee", 1, 2],
      ["bermuda-shorts", 1, 1],
    ],
    progress: "unfulfilled",
  },
  { shopper: 2, daysAgo: 2, lines: [["sequined-dress", 0, 1]], progress: "packed" },
  {
    shopper: 3,
    daysAgo: 4,
    lines: [
      ["relaxed-corduroy-shirt", 1, 1],
      ["essential-tee", 2, 1],
    ],
    progress: "shipped",
  },
  { shopper: 4, daysAgo: 6, lines: [["cotton-sweater", 0, 1]], progress: "delivered" },
  {
    shopper: 5,
    daysAgo: 9,
    lines: [
      ["traveller-shirt", 2, 1],
      ["skinny-trousers", 1, 1],
    ],
    progress: "delivered",
  },
  { shopper: 0, daysAgo: 12, lines: [["pocket-sweatshirt", 1, 1]], progress: "canceled" },
  {
    shopper: 2,
    daysAgo: 13,
    lines: [
      ["sleeve-sweater", 1, 1],
      ["gift-card", 1, 1],
    ],
    progress: "delivered",
  },
];

const reviews: Array<{
  product: string;
  rating: number;
  name: string;
  body: string;
  approved: boolean;
}> = [
  {
    product: "textured-sweater",
    rating: 5,
    name: "Emma W.",
    body: "So soft and warm. The fit is relaxed without being shapeless. Ordering a second colour.",
    approved: true,
  },
  {
    product: "textured-sweater",
    rating: 4,
    name: "Noah G.",
    body: "Great sweater, runs slightly large. I sized down and it is perfect.",
    approved: true,
  },
  {
    product: "cotton-sweater",
    rating: 5,
    name: "Ava M.",
    body: "Lovely weight for spring, and the colour is exactly as pictured.",
    approved: true,
  },
  {
    product: "relaxed-corduroy-shirt",
    rating: 4,
    name: "Lucas K.",
    body: "Nice thick corduroy and roomy pockets. Sleeves a touch long for me.",
    approved: false,
  },
  {
    product: "sequined-dress",
    rating: 5,
    name: "Olivia B.",
    body: "Wore it to a wedding and got compliments all night. Lining is comfortable too.",
    approved: false,
  },
  {
    product: "essential-tee",
    rating: 3,
    name: "Liam C.",
    body: "Good basic tee, but it shrank a little after the first wash.",
    approved: false,
  },
];

// ---------------------------------------------------------------------------------------------
// Admin API client (through the local dev proxy, exactly like the browser)
// ---------------------------------------------------------------------------------------------

let sessionCookie = "";

async function api<T>(
  method: string,
  path: string,
  body?: unknown,
  idempotent = false,
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    Origin: adminOrigin,
    "Sec-Fetch-Site": "same-origin",
  };
  if (sessionCookie) headers.Cookie = sessionCookie;
  if (idempotent) headers["Idempotency-Key"] = `local-demo-${crypto.randomUUID()}`;
  let payload: string | null = null;
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const response = await fetch(`${adminOrigin}/api${path}`, { body: payload, headers, method });
  const setCookie = response.headers.get("set-cookie");
  const session = setCookie?.match(/shoppp_admin_session=[^;]+/)?.[0];
  if (session) sessionCookie = session;
  const text = await response.text();
  if (!response.ok)
    throw new Error(`${method} ${path} -> ${response.status}: ${text.slice(0, 600)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

async function upload(key: string, file: string): Promise<{ width: number; height: number }> {
  const bytes = new Uint8Array(readFileSync(join(imageDirectory, file)));
  const { width, height, format } = await sharp(bytes).metadata();
  if (!width || !height) throw new Error(`Could not read the size of ${file}.`);
  const response = await fetch(`${adminOrigin}/api/admin/media/${key}`, {
    body: bytes,
    headers: {
      "Content-Length": String(bytes.byteLength),
      "Content-Type": format === "png" ? "image/png" : "image/jpeg",
      Cookie: sessionCookie,
      Origin: adminOrigin,
      "Sec-Fetch-Site": "same-origin",
    },
    method: "PUT",
  });
  if (!response.ok)
    throw new Error(`Upload ${file} -> ${response.status}: ${await response.text()}`);
  return { width, height };
}

// ---------------------------------------------------------------------------------------------
// Local database (only for what the Admin cannot create)
// ---------------------------------------------------------------------------------------------

function openLocalDatabase(): Database {
  const files = readdirSync(localD1Directory).filter(
    (name) => name.endsWith(".sqlite") && name !== "metadata.sqlite",
  );
  if (files.length !== 1) {
    throw new Error("Expected exactly one local D1 database. Start the Admin dev server first.");
  }
  const db = new Database(join(localD1Directory, files[0]!));
  db.exec("PRAGMA busy_timeout = 10000");
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}

const daysAgo = (days: number, hour = 10) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - days);
  date.setUTCHours(hour, 15 + days, 0, 0);
  return date.toISOString();
};

// ---------------------------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------------------------

type ProductRecord = {
  id: string;
  name: string;
  variants: Array<{
    id: string;
    sku: string;
    title: string;
    optionValues: Record<string, string>;
    price: number;
  }>;
};

async function main() {
  try {
    await fetch(`${adminOrigin}/login`);
  } catch {
    throw new Error(
      `The Admin dev server is not running on ${adminOrigin}. Start it with: bun run --cwd apps/admin dev`,
    );
  }
  await api("POST", "/admin/auth/login", { email, password });
  const session = await api<{ data: { identityId: string } }>("GET", "/admin/session");
  const actorId = session.data.identityId;

  const db = openLocalDatabase();
  const demoSlugs = [...products.map(({ key }) => key), giftCard.key];
  const existingSlugs = (
    db.query("SELECT slug FROM products").all() as Array<{ slug: string }>
  ).map(({ slug }) => slug);
  const foreign = existingSlugs.filter((slug) => !demoSlugs.includes(slug));
  if (foreign.length) {
    console.log(
      `The local store already has products of its own (${foreign.slice(0, 3).join(", ")}); nothing was changed. ` +
        "To start over, stop the dev server, delete apps/api/.wrangler/state, start it again and rerun.",
    );
    return;
  }

  // Products ------------------------------------------------------------------------------
  const records = new Map<string, ProductRecord>();
  const allProducts = [
    ...products.map((product) => ({ ...product, gift: false })),
    {
      ...giftCard,
      category: "Gift cards",
      colors: [] as string[],
      sizes: [] as string[],
      price: 0,
      stock: giftCard.amounts.map(() => 999),
      gift: true,
      draft: false,
    },
  ];
  for (const product of allProducts) {
    if (existingSlugs.includes(product.key)) continue;
    const media = [];
    for (const [index, file] of product.images.entries()) {
      const r2Key = `catalog/local-demo/${product.key}/${index + 1}-${file}`;
      const size = await upload(r2Key, file);
      media.push({
        altText: `${product.name}${index ? ` — view ${index + 1}` : ""}`,
        r2Key,
        ...size,
      });
    }
    const variants = product.gift
      ? giftCard.amounts.map((amount) => ({
          optionValues: { amount: `$${amount / 100}` },
          price: amount,
          title: `$${amount / 100}`,
          sku: `LT-GIFT-${amount / 100}`,
        }))
      : product.colors.flatMap((color) =>
          product.sizes.map((size) => ({
            optionValues: { color, size },
            price: product.price,
            title: `${color} / ${size}`,
            sku: `LT-${product.key.toUpperCase()}-${color.slice(0, 3).toUpperCase()}-${size}`,
          })),
        );
    const optionDefinitions = product.gift
      ? [
          {
            name: "amount",
            presentation: "text",
            values: variants.map(({ title }) => ({ label: title })),
          },
        ]
      : [
          {
            name: "color",
            presentation: "text",
            values: product.colors.map((label) => ({ label })),
          },
          { name: "size", presentation: "text", values: product.sizes.map((label) => ({ label })) },
        ];
    await api("POST", "/admin/catalog/products", {
      categories: [
        { name: product.category, slug: product.category.toLowerCase().replaceAll(" ", "-") },
      ],
      description: product.description,
      media,
      name: product.name,
      optionDefinitions,
      seoDescription: product.description.slice(0, 160),
      seoTitle: `${product.name} | ${store.name}`.slice(0, 70),
      slug: product.key,
      variants: variants.map((variant) => ({
        optionValues: variant.optionValues,
        prices: [
          {
            amount: variant.price,
            ...(!product.gift && "compareAt" in product && product.compareAt
              ? { compareAtAmount: product.compareAt }
              : {}),
            currency: "USD",
            priceListCode: "GLOBAL-USD",
          },
        ],
        sku: variant.sku,
        title: variant.title,
        weightGrams: product.gift ? 0 : 450,
      })),
    });
  }
  for (const product of allProducts) {
    const row = db.query("SELECT id, name FROM products WHERE slug = ?").get(product.key) as {
      id: string;
      name: string;
    } | null;
    if (!row) throw new Error(`Product ${product.key} was not stored.`);
    const variants = db
      .query(
        `SELECT v.id, v.sku, v.title, v.option_values_json, p.amount
           FROM product_variants v JOIN prices p ON p.variant_id = v.id
          WHERE v.product_id = ? ORDER BY v.rowid`,
      )
      .all(row.id) as Array<{
      id: string;
      sku: string;
      title: string;
      option_values_json: string;
      amount: number;
    }>;
    records.set(product.key, {
      id: row.id,
      name: row.name,
      variants: variants.map((variant) => ({
        id: variant.id,
        optionValues: JSON.parse(variant.option_values_json) as Record<string, string>,
        price: variant.amount,
        sku: variant.sku,
        title: variant.title,
      })),
    });
  }
  console.log(`Products ready: ${records.size}.`);

  // Publishing a product locally needs a storefront build hook, which local development does not
  // run. Mark the products published directly, the same status change the publish step makes.
  const now = new Date().toISOString();
  const publish = db.query(
    "UPDATE products SET status = 'published', published_at = ?, version = version + 1, updated_at = ? WHERE id = ? AND status = 'draft'",
  );
  for (const product of allProducts) {
    if (!product.draft) publish.run(now, now, records.get(product.key)!.id);
  }

  // Stock: one warehouse, then real adjustments through the Admin so the history has entries.
  db.query("INSERT OR IGNORE INTO warehouses (id, code, name, created_at) VALUES (?, ?, ?, ?)").run(
    "wh_primary",
    "PRIMARY",
    "Main warehouse",
    now,
  );
  const createItem = db.query(
    `INSERT OR IGNORE INTO inventory_items
       (variant_id, warehouse_id, on_hand_quantity, reserved_quantity, oversell_limit, version, updated_at)
     VALUES (?, 'wh_primary', 0, 0, 0, 0, ?)`,
  );
  for (const product of allProducts) {
    const record = records.get(product.key)!;
    for (const [index, variant] of record.variants.entries()) {
      if (createItem.run(variant.id, now).changes === 0) continue;
      const quantity = product.stock[index] ?? 0;
      if (quantity > 0) {
        await api(
          "POST",
          `/admin/inventory/${variant.id}/wh_primary/adjustments`,
          { quantityDelta: quantity, reason: "Opening stock count" },
          true,
        );
      }
    }
  }
  console.log("Stocked the main warehouse.");

  // Collections ---------------------------------------------------------------------------
  const existingCollections = (
    db.query("SELECT slug FROM collections").all() as Array<{ slug: string }>
  ).map(({ slug }) => slug);
  for (const collection of collections) {
    if (existingCollections.includes(collection.slug)) continue;
    await api("POST", "/admin/catalog/collections", {
      description: collection.description,
      name: collection.name,
      productIds: collection.products.map((key) => records.get(key)!.id),
      reason: "Local demo store",
      seoDescription: collection.description,
      seoTitle: `${collection.name} | ${store.name}`,
      slug: collection.slug,
      status: "published",
    });
  }
  const collectionIds = new Map(
    (db.query("SELECT id, slug FROM collections").all() as Array<{ id: string; slug: string }>).map(
      ({ id, slug }) => [slug, id],
    ),
  );
  console.log(`Created ${collections.length} collections.`);

  // Store details -------------------------------------------------------------------------
  const logoAsset = db
    .query("SELECT id FROM product_media WHERE product_id = ? AND r2_key LIKE '%logo%'")
    .get(records.get("gift-card")!.id) as { id: string } | null;
  if (!logoAsset) throw new Error("The logo image was not stored.");
  const identity = await api<{ data: { storefrontName?: string; version?: number } | null }>(
    "GET",
    "/admin/settings/store-identity",
  );
  if (identity.data?.storefrontName !== store.name)
    await api(
      "PUT",
      "/admin/settings/store-identity",
      {
        expectedVersion: identity.data?.version ?? null,
        faviconAssetId: null,
        logoAssets: [{ assetId: logoAsset.id, variant: "primary" }],
        reason: "Local demo store",
        seo: { description: store.seoDescription, title: store.name },
        socialShareAssetId: null,
        storefrontName: store.name,
        tagline: store.tagline,
      },
      true,
    );
  const contact = await api<{
    data: { launchVersion: string | null; profileVersion: string | null; supportEmail: string };
  }>("GET", "/admin/settings/contact");
  if (contact.data.supportEmail !== store.supportEmail)
    await api(
      "PUT",
      "/admin/settings/contact",
      {
        expectedLaunchVersion: contact.data.launchVersion,
        expectedProfileVersion: contact.data.profileVersion,
        privacyContactEmail: store.privacyEmail,
        profile: {
          locations: [],
          publicPhone: null,
          publishPrivacyEmail: false,
          publishSupportEmail: true,
          serviceHours: null,
          socials: [],
          timeZone: null,
        },
        reason: "Local demo store",
        supportEmail: store.supportEmail,
      },
      true,
    );
  console.log("Saved store details and contact email.");

  // Pages ---------------------------------------------------------------------------------
  const pages = [
    {
      slug: "about-us",
      title: "About Us",
      summary: "Who we are and how we make our clothes.",
      body: [
        { id: "intro", kind: "heading", level: 2, text: "Made to last" },
        {
          id: "story",
          kind: "paragraph",
          text: "Lumen & Thread started in a small studio with one idea: clothing you will still want to wear in ten years. We work with natural fibres, small mills and honest prices.",
        },
        {
          id: "values",
          kind: "paragraph",
          text: "We choose natural, long-lasting fabrics, produce in small batches and repair anything you buy from us for free, for life.",
        },
      ],
    },
    {
      slug: "faq",
      title: "FAQ",
      summary: "Answers to the questions we hear most.",
      body: [
        { id: "shipping-q", kind: "heading", level: 2, text: "How long does shipping take?" },
        {
          id: "shipping-a",
          kind: "paragraph",
          text: "Orders ship within 2 business days and arrive in 3 to 5 days.",
        },
        { id: "returns-q", kind: "heading", level: 2, text: "Can I return an item?" },
        {
          id: "returns-a",
          kind: "paragraph",
          text: "Yes. Unworn items can be returned within 30 days for a full refund.",
        },
      ],
    },
  ];
  const pageIds = new Map<string, string>();
  const existingPages = await api<{
    data: Array<{ id: string; slug: string; status: string; version: number }>;
  }>("GET", "/admin/content/pages?pageSize=100");
  for (const page of pages) {
    const found = existingPages.data.find(({ slug }) => slug === page.slug);
    if (found) {
      if (found.status !== "published") {
        await api(
          "POST",
          `/admin/content/pages/${found.id}/publish`,
          { confirm: true, expectedVersion: found.version, reason: "Local demo store" },
          true,
        );
      }
      pageIds.set(page.slug, found.id);
      continue;
    }
    const created = await api<{ data: { id: string; version: number } }>(
      "POST",
      "/admin/content/pages",
      {
        body: page.body,
        reason: "Local demo store",
        seo: { description: page.summary, title: "" },
        slug: page.slug,
        summary: page.summary,
        title: page.title,
      },
      true,
    );
    await api(
      "POST",
      `/admin/content/pages/${created.data.id}/publish`,
      { confirm: true, expectedVersion: created.data.version, reason: "Local demo store" },
      true,
    );
    pageIds.set(page.slug, created.data.id);
  }
  console.log(`Published ${pages.length} pages.`);

  // Menus ---------------------------------------------------------------------------------
  const collectionTarget = (slug: string) => ({
    kind: "internal",
    reference: { id: collectionIds.get(slug)!, kind: "collection" },
  });
  const pageTarget = (slug: string) => ({
    kind: "internal",
    reference: { id: pageIds.get(slug)!, kind: "page" },
  });
  const menus = {
    header: [
      { id: "nav-home", label: "Home", target: { kind: "route", path: "/" } },
      { id: "nav-new", label: "New Arrivals", target: collectionTarget("new-arrivals") },
      { id: "nav-knitwear", label: "Knitwear", target: collectionTarget("knitwear") },
      { id: "nav-summer", label: "Summer Edit", target: collectionTarget("summer-edit") },
      { id: "nav-about", label: "About", target: pageTarget("about-us") },
    ],
    footer: [
      { id: "footer-about", label: "About Us", target: pageTarget("about-us") },
      { id: "footer-faq", label: "FAQ", target: pageTarget("faq") },
    ],
  };
  for (const [placement, items] of Object.entries(menus)) {
    const current = await api<{ data: { status: string } | null }>(
      "GET",
      `/admin/storefront/navigation/${placement}`,
    );
    if (current.data?.status === "published") continue;
    const saved = await api<{ data: { version: number } }>(
      "PUT",
      `/admin/storefront/navigation/${placement}`,
      {
        items: items.map((item, position) => ({ ...item, parentId: null, position })),
        reason: "Local demo store",
      },
      true,
    );
    await api(
      "POST",
      `/admin/storefront/navigation/${placement}/publish`,
      { confirm: true, expectedVersion: saved.data.version, reason: "Local demo store" },
      true,
    );
  }
  console.log("Published header and footer menus.");

  // Reviews and orders (no Admin create path; written to the local database) -------------
  const insertReview = db.query(
    `INSERT OR IGNORE INTO product_reviews
       (id, product_id, rating, display_name, body, status, submitted_at, moderated_at,
        moderated_by, moderation_reason, consent_accepted_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const updateLegacyReviewId = db.prepare(
    "UPDATE product_reviews SET id = ? WHERE id = ? AND product_id = ?",
  );
  reviews.forEach((review, index) => {
    const submitted = daysAgo(10 - index, 14);
    const productId = records.get(review.product)!.id;
    const reviewId = `review_shopppdemo${String(index + 1).padStart(12, "0")}`;
    updateLegacyReviewId.run(reviewId, `review_local_demo_${index + 1}`, productId);
    insertReview.run(
      reviewId,
      productId,
      review.rating,
      review.name,
      review.body,
      review.approved ? "approved" : "pending",
      submitted,
      review.approved ? daysAgo(9 - index, 16) : null,
      review.approved ? actorId : null,
      review.approved ? "Looks good" : null,
      submitted,
    );
  });

  const ordersExist = db.query("SELECT 1 FROM orders WHERE id = 'ord_local_demo_1001'").get();
  if (!ordersExist)
    db.transaction(() => {
      orders.forEach((order, index) => {
        const number = 1001 + index;
        const id = `ord_local_demo_${number}`;
        const shopper = shoppers[order.shopper]!;
        const createdAt = daysAgo(order.daysAgo, 9 + (index % 8));
        const lines = order.lines.map(([key, variantIndex, quantity]) => {
          const record = records.get(key)!;
          const variant = record.variants[variantIndex]!;
          return { quantity, record, variant, total: variant.price * quantity };
        });
        const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
        const shipping = subtotal >= 10000 ? 0 : 900;
        const total = subtotal + shipping;
        const address = {
          city: shopper.city,
          countryCode: "US",
          line1: shopper.line1,
          name: shopper.name,
          postalCode: shopper.postal,
          region: shopper.region,
        };
        db.query(
          `INSERT INTO carts (id, public_token_hash, currency, pricing_context_json, promotion_context_json,
           status, expires_at, created_at, updated_at)
         VALUES (?, ?, 'USD', '{}', '{}', 'active', ?, ?, ?)`,
        ).run(
          `cart_local_demo_${number}`,
          `sha256:local-demo-cart-${number}`,
          createdAt,
          createdAt,
          createdAt,
        );
        // Same chain a real checkout leaves behind: the stock reservation is what lets the order
        // exist, and inserting the order confirms it and converts the cart.
        db.query(
          `INSERT INTO inventory_reservation_groups
           (id, cart_id, idempotency_key, status, expires_at, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?)`,
        ).run(
          `irg_local_demo_${number}`,
          `cart_local_demo_${number}`,
          `local-demo-reservation-${number}`,
          createdAt,
          createdAt,
          createdAt,
        );
        lines.forEach((line, lineIndex) => {
          db.query(
            `INSERT INTO inventory_reservations
             (id, group_id, cart_id, checkout_attempt_id, variant_id, warehouse_id, quantity, status,
              expires_at, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 'wh_primary', ?, 'active', ?, ?, ?)`,
          ).run(
            `ir_local_demo_${number}_${lineIndex + 1}`,
            `irg_local_demo_${number}`,
            `cart_local_demo_${number}`,
            `checkout_local_demo_${number}`,
            line.variant.id,
            line.quantity,
            createdAt,
            createdAt,
            createdAt,
          );
        });
        db.query(
          `INSERT INTO checkout_attempts
           (id, cart_id, reservation_group_id, provider, provider_session_id, provider_payment_id,
            idempotency_key, currency, subtotal_amount, discount_amount, shipping_amount, tax_amount,
            grand_total_amount, shipping_address_json, email, snapshot_json, status, created_at, updated_at)
         VALUES (?, ?, ?, 'stripe', ?, ?, ?, 'USD', ?, 0, ?, 0, ?, ?, ?, '{"localDemo":true}', 'payment_pending', ?, ?)`,
        ).run(
          `checkout_local_demo_${number}`,
          `cart_local_demo_${number}`,
          `irg_local_demo_${number}`,
          `cs_local_demo_${number}`,
          `pi_local_demo_${number}`,
          `local-demo-checkout-${number}`,
          subtotal,
          shipping,
          total,
          JSON.stringify(address),
          shopper.email,
          createdAt,
          createdAt,
        );
        db.query(
          `INSERT INTO orders
           (id, public_reference, guest_access_token_hash, guest_access_expires_at, checkout_attempt_id,
            provider_payment_id, email, currency, subtotal_amount, discount_amount, shipping_amount,
            tax_amount, grand_total_amount, payment_status, order_status, fulfillment_status,
            environment, test_mode, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', ?, 0, ?, 0, ?, ?, ?, ?, 'development', 0, ?, ?)`,
        ).run(
          id,
          `ORD-${number}`,
          `sha256:local-demo-order-${number}`,
          daysAgo(order.daysAgo - 30),
          `checkout_local_demo_${number}`,
          `pi_local_demo_${number}`,
          shopper.email,
          subtotal,
          shipping,
          total,
          order.progress === "canceled" ? "canceled" : "paid",
          "confirmed",
          "unfulfilled",
          createdAt,
          createdAt,
        );
        db.query(
          `INSERT INTO order_addresses (id, order_id, kind, name, line1, city, region, postal_code, country_code)
         VALUES (?, ?, 'shipping', ?, ?, ?, ?, ?, 'US')`,
        ).run(
          `oa_local_demo_${number}`,
          id,
          shopper.name,
          shopper.line1,
          shopper.city,
          shopper.region,
          shopper.postal,
        );
        lines.forEach((line, lineIndex) => {
          db.query(
            `INSERT INTO order_lines
             (id, order_id, product_id, variant_id, sku, product_name, variant_name, option_values_json,
              quantity, unit_price_amount, discount_amount, tax_amount, line_total_amount, currency)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 'USD')`,
          ).run(
            `ol_local_demo_${number}_${lineIndex + 1}`,
            id,
            line.record.id,
            line.variant.id,
            line.variant.sku,
            line.record.name,
            line.variant.title,
            JSON.stringify(line.variant.optionValues),
            line.quantity,
            line.variant.price,
            line.total,
          );
        });
        if (order.progress === "canceled") {
          db.query(
            `INSERT INTO order_events (id, order_id, from_status, to_status, actor_id, reason, created_at)
           VALUES (?, ?, 'confirmed', 'canceled', ?, 'Customer asked to cancel', ?)`,
          ).run(`oe_local_demo_${number}_canceled`, id, actorId, daysAgo(order.daysAgo, 18));
          return;
        }
        const last = FULFILMENT_STEPS.indexOf(order.progress);
        for (let step = 1; step <= last; step += 1) {
          const to = FULFILMENT_STEPS[step]!;
          db.query(
            `INSERT INTO fulfillment_events
             (id, order_id, from_status, to_status, tracking_number, carrier, actor_id, reason, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
          ).run(
            `fe_local_demo_${number}_${to}`,
            id,
            FULFILMENT_STEPS[step - 1]!,
            to,
            to === "shipped" ? `1Z999AA1${number}0000` : null,
            to === "shipped" ? "UPS" : null,
            actorId,
            daysAgo(Math.max(order.daysAgo - step, 0), 11 + step),
          );
        }
      });
    })();
  console.log(`Added ${reviews.length} reviews and ${orders.length} orders.`);
  db.close();

  console.log(`\nDone. Open ${adminOrigin} and sign in as ${email}.`);
}

await main();
