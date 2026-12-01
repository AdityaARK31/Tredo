// Stock tables: products, stock_adjustments, product_stock_types
// Run from the project root (needs lib/schema.sql), e.g.:  npx tsx tests/stock-full-test.ts
import Database from "better-sqlite3";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const SUITE_TITLE = "TREDO STOCK (products + stock_adjustments + product_stock_types)";
const LOG_NAME = "stock-full-test-log";

const logDir = join(process.cwd(), "test-results");
mkdirSync(logDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const logPath = join(logDir, `${LOG_NAME}-${stamp}.txt`);
const logLines: string[] = [];
let passed = 0;
let failed = 0;
let testNumber = 0;

type Outcome = "ACCEPT" | "REJECT";
type Case = { category: string; value: unknown; expected: Outcome };
type Row = Record<string, unknown>;
interface Spec {
  table: string;
  prefix: string;
  /** A fresh, fully valid row containing only the columns that must be supplied (defaulted columns are left out). */
  base: () => Row;
  /** 10 test-template cases per column. Every column of the table must have an entry. */
  kinds: Record<string, Case[]>;
  /** Expected stored value when a defaulted column is omitted. */
  expectedDefaults?: Record<string, unknown>;
}

function log(s: string) { console.log(s); logLines.push(s); }
function repr(value: unknown): string {
  if (typeof value === "string") {
    const text = value.length > 40 ? `${value.slice(0, 20)}...[${value.length} chars]` : value;
    return JSON.stringify(text);
  }
  if (value === null) return "NULL";
  if (value === undefined) return "DEFAULT/OMITTED";
  return String(value);
}
function attempt(fn: () => void): Outcome { try { fn(); return "ACCEPT"; } catch { return "REJECT"; } }
function must(condition: boolean, message: string) { if (!condition) throw new Error(message); }

function runTest(id: string, table: string, column: string, category: string,
  input: unknown, expected: Outcome, action: () => Outcome) {
  const savepoint = `test_${++testNumber}`;
  db.exec(`SAVEPOINT ${savepoint}`);
  const head = `${id} | ${table}.${column} | ${category} | Input=${repr(input)} | Expected=${expected}`;
  try {
    const actual = action();
    if (actual === expected) { passed++; log(`[PASS] ${head} | Actual=${actual}`); }
    else { failed++; log(`[FAIL] ${head} | Actual=${actual}`); }
  } catch (e) {
    failed++;
    log(`[FAIL] ${head} | Actual=ERROR: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    db.exec(`ROLLBACK TO ${savepoint}`);
    db.exec(`RELEASE ${savepoint}`);
  }
}

// ---------- database ----------
const db = new Database(":memory:");
db.pragma("foreign_keys = ON");
db.exec(readFileSync(join(process.cwd(), "lib", "schema.sql"), "utf8"));
// Same additions as lib/migrations.ts: v1 (order payment indexes) and v3 (reviews.rating).
db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_checkout_request ON orders(user_id, checkout_request_id) WHERE checkout_request_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_stripe_session ON orders(stripe_checkout_session_id) WHERE stripe_checkout_session_id IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_stripe_payment_intent ON orders(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_orders_unresolved_payment ON orders(payment_method, payment_status, checkout_expires_at);
  ALTER TABLE reviews ADD COLUMN rating INTEGER NOT NULL DEFAULT 0;
`);

// Parent rows used by foreign keys. Large ids so they never collide with the id boundary tests.
const FIX_A = 1000001;
const FIX_B = 1000002;
for (const id of [FIX_A, FIX_B]) {
  db.prepare("INSERT INTO users (id, name, email, password) VALUES (?, ?, ?, ?)")
    .run(id, `Fixture User ${id}`, `fixture-${id}@example.test`, "hashed_password");
  db.prepare(`INSERT INTO products (id, name, sku, availability, price, color, quantity, product_details, category, subcategory, brand, slug, is_active)
    VALUES (?, 'Fixture Product', ?, 'In Stock', 10, 'Black', 5, 'Fixture details', 'Menswear', 'Shirts', 'Tredo', ?, 1)`)
    .run(id, `FIX-${id}`, `fixture-product-${id}`);
  db.prepare(`INSERT INTO orders (id, user_id, full_name, phone, email, address, subtotal, delivery_fee, total)
    VALUES (?, ?, 'Fixture Buyer', '0000000', 'buyer@example.test', '1 Test Street', 10, 2, 12)`)
    .run(id, FIX_A);
}

let sequence = 0;
const next = () => ++sequence;
const freshSku = () => `SKU-${next()}`;
const freshSlug = () => `slug-${next()}`;
const freshText = (label: string) => `${label}-${next()}`;
const freshEmail = () => `fulltest-${next()}@example.test`;

function insert(spec: Spec, overrides: Row = {}, omit: string[] = []) {
  const row: Row = { ...spec.base(), ...overrides };
  for (const key of omit) delete row[key];
  const cols = Object.keys(row).filter((k) => row[k] !== undefined);
  const vals: any[] = cols.map((k) => row[k]);
  db.prepare(`INSERT INTO ${spec.table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`).run(...vals);
}
function count(sql: string, ...params: any[]): number {
  return (db.prepare(sql).get(...params) as { n: number }).n;
}

// ---------- case builders (10 template categories per column) ----------
const A: Outcome = "ACCEPT";
const R: Outcome = "REJECT";

/** Text column. min/max = length CHECK bounds, or null when the schema has none (nominal max 255 is used for the boundary values). */
function textCases(min: number | null, max: number | null): Case[] {
  const N = max ?? 255;
  const ok = (len: number): Outcome => (len >= (min ?? 0) && len <= (max ?? Infinity) ? A : R);
  const mk = (category: string, value: string | number): Case => ({ category, value, expected: ok(String(value).length) });
  return [
    mk("Extreme Min", ""), mk("Min -1", ""), mk("Min (Boundary)", "A"), mk("Min +1", "AB"),
    mk("Max -1", "N".repeat(N - 1)), mk("Max (Boundary)", "X".repeat(N)), mk("Max +1", "Y".repeat(N + 1)),
    mk("Mid", "M".repeat(Math.round(N / 2))), mk("Extreme Max", "Z".repeat(max === null ? 100000 : N * 5)),
    mk("Invalid data type", 123), // TEXT affinity stores 123 as '123'
  ];
}
/** Timestamp stored as free TEXT (no format CHECK in the schema). */
function tsCases(): Case[] {
  const v: Array<[string, string | number]> = [
    ["Extreme Min", ""], ["Min -1", ""], ["Min (Boundary)", "0"], ["Min +1", "1"],
    ["Max -1", "t".repeat(254)], ["Max (Boundary)", "t".repeat(255)], ["Max +1", "t".repeat(256)],
    ["Mid", "2026-12-01T12:00:00.000Z"], ["Extreme Max", "t".repeat(1000)], ["Invalid data type", 123],
  ];
  return v.map(([category, value]) => ({ category, value, expected: A }));
}
/** INTEGER PRIMARY KEY. SQLite accepts any integer (negative too); only non-integer text is a datatype mismatch. */
function idCases(): Case[] {
  const v: Array<[string, unknown]> = [
    ["Extreme Min", -2147483648], ["Min -1", -1], ["Min (Boundary)", 1], ["Min +1", 2],
    ["Max -1", 2147483646], ["Max (Boundary)", 2147483647], ["Max +1", 2147483648],
    ["Mid", 100000], ["Extreme Max", 9007199254740991], ["Invalid data type", "not-an-integer"],
  ];
  return v.map(([category, value]) => ({ category, value, expected: typeof value === "string" ? R : A }));
}
/** Integer foreign key to a parent row that exists only for FIX_A / FIX_B. */
function fkIntCases(): Case[] {
  const v: Array<[string, unknown, Outcome]> = [
    ["Extreme Min", -2147483648, R], ["Min -1", 0, R], ["Min (Boundary)", 1, R], ["Min +1", 2, R],
    ["Max -1", 2147483646, R], ["Max (Boundary)", 2147483647, R], ["Max +1", 2147483648, R],
    ["Mid", FIX_A, A], ["Extreme Max", 9007199254740991, R], ["Invalid data type", "not-an-integer", R],
  ];
  return v.map(([category, value, expected]) => ({ category, value, expected }));
}
/** REAL column with CHECK (col >= 0). */
function realCases(): Case[] {
  const v: Array<[string, unknown]> = [
    ["Extreme Min", -999999999], ["Min -1", -0.01], ["Min (Boundary)", 0], ["Min +1", 0.01],
    ["Max -1", 999999999.99], ["Max (Boundary)", 1000000000], ["Max +1", 1000000000.01],
    ["Mid", 49.99], ["Extreme Max", 1e308],
    ["Invalid data type", "abc"], // tables are not STRICT: text is stored, and any text compares as > 0 in a CHECK
  ];
  return v.map(([category, value]) => ({ category, value, expected: typeof value === "string" ? A : (value as number) >= 0 ? A : R }));
}
/** INTEGER column with CHECK (col >= lo). */
function intCases(lo: number): Case[] {
  const v: Array<[string, unknown]> = [
    ["Extreme Min", -2147483648], ["Min -1", lo - 1], ["Min (Boundary)", lo], ["Min +1", lo + 1],
    ["Max -1", 2147483646], ["Max (Boundary)", 2147483647], ["Max +1", 2147483648],
    ["Mid", 100000], ["Extreme Max", 9007199254740991],
    ["Invalid data type", "not-a-number"], // not STRICT: stored as text, passes the >= CHECK
  ];
  return v.map(([category, value]) => ({ category, value, expected: typeof value === "string" ? A : (value as number) >= lo ? A : R }));
}
/** INTEGER column with CHECK (col IN (0, 1)). */
function boolCases(): Case[] {
  const v: Array<[string, unknown]> = [
    ["Extreme Min", -999], ["Min -1", -1], ["Min (Boundary)", 0], ["Min +1", 1], ["Max -1", 0],
    ["Max (Boundary)", 1], ["Max +1", 2], ["Mid", 0], ["Extreme Max", 999], ["Invalid data type", "active"],
  ];
  return v.map(([category, value]) => ({ category, value, expected: value === 0 || value === 1 ? A : R }));
}
/** TEXT column with CHECK (col IN (...)). */
function enumCases(values: string[]): Case[] {
  const n = values.length;
  const last = values[n - 1];
  const v: Array<[string, unknown]> = [
    ["Extreme Min", ""], ["Min -1", "Unknown"], ["Min (Boundary)", values[0]], ["Min +1", values[1]],
    ["Max -1", values[n - 2]], ["Max (Boundary)", last], ["Max +1", `${last}_x`],
    ["Mid", values[Math.floor(n / 2)]], ["Extreme Max", "Z".repeat(1000)], ["Invalid data type", 123],
  ];
  return v.map(([category, value]) => ({ category, value, expected: values.includes(value as string) ? A : R }));
}

// ---------- generic per-table runner ----------
type ColumnInfo = { name: string; notnull: number; dflt_value: string | null; pk: number };
function tableInfo(table: string) { return db.prepare(`PRAGMA table_info(${table})`).all() as ColumnInfo[]; }

function runSpec(spec: Spec) {
  const info = tableInfo(spec.table);
  const singlePk = info.filter((c) => c.pk > 0).length === 1;
  const tid = (col: string, suffix: string) => `${spec.prefix}-${col.toUpperCase()}-${suffix}`;

  // 1) 10 template categories for every column
  for (const col of info) {
    const cases = spec.kinds[col.name];
    if (!cases) throw new Error(`No test case mapping for ${spec.table}.${col.name}`);
    if (cases.length !== 10) throw new Error(`${spec.table}.${col.name} must have exactly 10 cases`);
    cases.forEach((c, i) => {
      runTest(tid(col.name, String(i + 1).padStart(2, "0")), spec.table, col.name, c.category, c.value, c.expected,
        () => attempt(() => insert(spec, { [col.name]: c.value })));
    });
  }
  // 2) explicit NULL (distinct from an invalid data type)
  for (const col of info) {
    if (col.pk > 0 && singlePk) continue; // INTEGER PRIMARY KEY: NULL means "generate an id" (see DEFAULT test)
    const required = col.notnull === 1;
    runTest(tid(col.name, "NULL"), spec.table, col.name,
      required ? "Other test: required field NULL" : "Other test: optional field NULL",
      null, required ? R : A, () => attempt(() => insert(spec, { [col.name]: null })));
  }
  // 3) omitted column: required -> rejected, defaulted/optional -> default applied
  for (const col of info) {
    const isRowidPk = col.pk > 0 && singlePk;
    const hasDefault = col.dflt_value !== null || isRowidPk;
    if (col.notnull === 1 && !hasDefault) {
      runTest(tid(col.name, "OMIT"), spec.table, col.name, "Other test: required field omitted", undefined, R,
        () => attempt(() => insert(spec, {}, [col.name])));
    } else {
      runTest(tid(col.name, "DEFAULT"), spec.table, col.name, "Other test: omitted/default value", undefined, A, () => {
        insert(spec, {}, [col.name]);
        const row = db.prepare(`SELECT ${col.name} AS v FROM ${spec.table} ORDER BY rowid DESC LIMIT 1`).get() as { v: unknown };
        const expectedDefault = spec.expectedDefaults?.[col.name];
        if (expectedDefault !== undefined) must(row.v === expectedDefault, `default is ${repr(row.v)}, expected ${repr(expectedDefault)}`);
        else if (isRowidPk) must(Number.isInteger(row.v) && Number(row.v) > 0, "ID not auto-generated positive integer");
        else if (col.notnull === 1) must(row.v !== null && row.v !== "", `${col.name} default not populated`);
        else must(row.v === null, `optional column should be NULL, got ${repr(row.v)}`);
        return A;
      });
    }
  }
}

/** CHECK (col IN (...)) is case-sensitive: an upper-cased value must be rejected. */
function enumCaseTest(spec: Spec, id: string, column: string, value: string) {
  runTest(id, spec.table, column, "Other test: enum is case-sensitive", value.toUpperCase(), R,
    () => attempt(() => insert(spec, { [column]: value.toUpperCase() })));
}

function startLog(lines: string[]) {
  log(`${SUITE_TITLE} — FULL ATTRIBUTE TEST LOG`);
  log(`Started: ${new Date().toISOString()}`);
  log("Database: isolated in-memory SQLite; project database is untouched");
  log("Schema: lib/schema.sql + the index/column additions from lib/migrations.ts (v1 payment indexes, v3 reviews.rating)");
  for (const line of lines) log(line);
  log("Each column runs all 10 test-template categories, then NULL / omitted-value checks.");
  log("Expected values describe what the SQLite schema itself enforces; rules enforced only by the API are noted as ACCEPT.");
  log("=".repeat(125));
}
function finish() {
  log("=".repeat(125));
  log(`SUMMARY: ${passed} PASSED, ${failed} FAILED, ${passed + failed} TOTAL`);
  log(`Finished: ${new Date().toISOString()}`);
  writeFileSync(logPath, logLines.join("\n") + "\n", "utf8");
  log(`Log saved to: ${logPath}`);
  db.close();
  if (failed > 0) process.exitCode = 1;
}

// ---------- products ----------
const products: Spec = {
  table: "products",
  prefix: "P",
  base: () => ({
    name: "Valid Product", sku: freshSku(), availability: "In Stock", price: 10, color: "Black", quantity: 5,
    product_details: "Valid details", category: "Menswear", subcategory: "Shirts", brand: "Tredo", slug: freshSlug(),
  }),
  expectedDefaults: { is_active: 0 },
  kinds: {
    id: idCases(), name: textCases(null, null), sku: textCases(null, null), availability: textCases(null, null),
    price: realCases(), color: textCases(null, null), quantity: intCases(0), product_details: textCases(null, null),
    category: textCases(null, null), subcategory: textCases(null, null), brand: textCases(null, null),
    slug: textCases(null, null), is_active: boolCases(), created_at: tsCases(), updated_at: tsCases(),
  },
};

function productExtraTests() {
  runTest("P-SKU-UNIQUE-01", "products", "sku", "Other test: duplicate sku", `FIX-${FIX_A}`, R,
    () => attempt(() => insert(products, { sku: `FIX-${FIX_A}` })));
  runTest("P-SKU-UNIQUE-02", "products", "sku", "Other test: duplicate sku with different case", `fix-${FIX_A}`, R,
    () => attempt(() => insert(products, { sku: `fix-${FIX_A}` })));
  runTest("P-SLUG-UNIQUE-01", "products", "slug", "Other test: duplicate slug", `fixture-product-${FIX_A}`, R,
    () => attempt(() => insert(products, { slug: `fixture-product-${FIX_A}` })));
  // slug is UNIQUE but not COLLATE NOCASE, so only the exact text collides.
  runTest("P-SLUG-UNIQUE-02", "products", "slug", "Other test: duplicate slug with different case", `FIXTURE-PRODUCT-${FIX_A}`, A,
    () => attempt(() => insert(products, { slug: `FIXTURE-PRODUCT-${FIX_A}` })));
}

// ---------- stock_adjustments ----------
const adjustments: Spec = {
  table: "stock_adjustments",
  prefix: "SA",
  base: () => ({ request_id: freshText("req"), product_id: FIX_A, sku: `FIX-${FIX_A}`, delta: 1, reason: "Restock" }),
  kinds: {
    id: idCases(),
    request_id: textCases(null, null),
    product_id: fkIntCases(), // nullable FK -> products(id) ON DELETE SET NULL
    sku: textCases(null, null),
    // CHECK (delta <> 0): any non-zero integer is valid; 0 (the middle of the signed range) is the only rejected value.
    delta: ([
      ["Extreme Min", -9007199254740991, A], ["Min -1", -2147483649, A], ["Min (Boundary)", -2147483648, A],
      ["Min +1", -2147483647, A], ["Max -1", 2147483646, A], ["Max (Boundary)", 2147483647, A],
      ["Max +1", 2147483648, A], ["Mid", 0, R], ["Extreme Max", 9007199254740991, A],
      ["Invalid data type", "abc", A], // not STRICT: text is stored and 'abc' <> 0
    ] as Array<[string, unknown, Outcome]>).map(([category, value, expected]): Case => ({ category, value, expected })),
    reason: textCases(null, null),
    created_at: tsCases(),
  },
};

// ---------- product_stock_types ----------
const STOCK_TYPES = ["Eid Stock", "Diwali Stock", "Chrismas Stock"]; // spelling matches the schema CHECK
const stockTypes: Spec = {
  table: "product_stock_types",
  prefix: "PST",
  base: () => ({ product_id: FIX_A, stock_type: "Eid Stock" }),
  kinds: { product_id: fkIntCases(), stock_type: enumCases(STOCK_TYPES) },
};

startLog([`Tables: products, stock_adjustments, product_stock_types`]);

for (const spec of [products, adjustments, stockTypes]) runSpec(spec);

// ----- products: uniqueness + stock level rules -----
productExtraTests();
runTest("P-QUANTITY-UPDATE-01", "products", "quantity", "Other test: stock cannot go below zero (UPDATE 5 - 10)", -5, R,
  () => attempt(() => db.prepare("UPDATE products SET quantity = quantity - 10 WHERE id = ?").run(FIX_A)));
runTest("P-QUANTITY-UPDATE-02", "products", "quantity", "Other test: stock can reach exactly zero (UPDATE 5 - 5)", 0, A,
  () => attempt(() => db.prepare("UPDATE products SET quantity = quantity - 5 WHERE id = ?").run(FIX_A)));

// ----- stock_adjustments -----
runTest("SA-REQUEST_ID-UNIQUE-01", "stock_adjustments", "request_id", "Other test: duplicate request id (idempotency)", "REQ-DUP", R, () => {
  insert(adjustments, { request_id: "REQ-DUP" });
  return attempt(() => insert(adjustments, { request_id: "REQ-DUP" }));
});
runTest("SA-DELTA-02", "stock_adjustments", "delta", "Other test: smallest positive adjustment", 1, A, () => attempt(() => insert(adjustments, { delta: 1 })));
runTest("SA-DELTA-03", "stock_adjustments", "delta", "Other test: smallest negative adjustment", -1, A, () => attempt(() => insert(adjustments, { delta: -1 })));
runTest("SA-PRODUCT_ID-SETNULL-01", "stock_adjustments", "product_id", "Other test: product deleted -> history kept, product_id NULL", FIX_A, A, () => {
  insert(adjustments, { request_id: "REQ-SETNULL", product_id: FIX_A });
  db.prepare("DELETE FROM products WHERE id = ?").run(FIX_A);
  const row = db.prepare("SELECT product_id, sku FROM stock_adjustments WHERE request_id = 'REQ-SETNULL'").get() as { product_id: unknown; sku: string } | undefined;
  must(row !== undefined, "adjustment row was deleted along with the product");
  must(row!.product_id === null, "product_id was not set to NULL");
  must(row!.sku === `FIX-${FIX_A}`, "sku snapshot was lost");
  return A;
});

// ----- product_stock_types -----
runTest("PST-PK-01", "product_stock_types", "product_id+stock_type", "Other test: duplicate (product, type) pair", "Eid Stock", R, () => {
  insert(stockTypes, { product_id: FIX_A, stock_type: "Eid Stock" });
  return attempt(() => insert(stockTypes, { product_id: FIX_A, stock_type: "Eid Stock" }));
});
runTest("PST-PK-02", "product_stock_types", "product_id+stock_type", "Other test: same type on a different product", "Eid Stock", A, () => {
  insert(stockTypes, { product_id: FIX_A, stock_type: "Eid Stock" });
  return attempt(() => insert(stockTypes, { product_id: FIX_B, stock_type: "Eid Stock" }));
});
runTest("PST-PK-03", "product_stock_types", "product_id+stock_type", "Other test: all three types on one product", STOCK_TYPES.join(","), A, () => {
  for (const t of STOCK_TYPES) insert(stockTypes, { product_id: FIX_A, stock_type: t });
  must(count("SELECT COUNT(*) AS n FROM product_stock_types WHERE product_id = ?", FIX_A) === 3, "expected 3 rows");
  return A;
});
STOCK_TYPES.forEach((t, i) => enumCaseTest(stockTypes, `PST-STOCK_TYPE-CASE-0${i + 1}`, "stock_type", t));
runTest("PST-PRODUCT_ID-CASCADE-01", "product_stock_types", "product_id", "Other test: product deleted -> stock types cascade", FIX_A, A, () => {
  for (const t of STOCK_TYPES) insert(stockTypes, { product_id: FIX_A, stock_type: t });
  db.prepare("DELETE FROM products WHERE id = ?").run(FIX_A);
  must(count("SELECT COUNT(*) AS n FROM product_stock_types WHERE product_id = ?", FIX_A) === 0, "stock types were not deleted");
  return A;
});

finish();
