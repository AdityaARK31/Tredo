
import Database from "better-sqlite3";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const logDir = join(process.cwd(), "test-results");
mkdirSync(logDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const logPath = join(logDir, `user-staff-full-test-log-${stamp}.txt`);
const logLines: string[] = [];
let passed = 0;
let failed = 0;
let testNumber = 0;

function log(s: string) { console.log(s); logLines.push(s); }
function repr(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(value);
  if (value === null) return "NULL";
  if (value === undefined) return "DEFAULT/OMITTED";
  return String(value);
}
function runTest(id: string, table: "users" | "staff", column: string, category: string,
  input: unknown, expected: "ACCEPT" | "REJECT", action: () => void) {
  const savepoint = `test_${++testNumber}`;
  db.exec(`SAVEPOINT ${savepoint}`);
  try {
    action();
    passed++;
    log(`[PASS] ${id} | ${table}.${column} | ${category} | Input=${repr(input)} | Expected=${expected} | Actual=${expected}`);
  } catch (e) {
    failed++;
    log(`[FAIL] ${id} | ${table}.${column} | ${category} | Input=${repr(input)} | Expected=${expected} | Actual=${e instanceof Error ? e.message : String(e)}`);
  } finally {
    db.exec(`ROLLBACK TO ${savepoint}`);
    db.exec(`RELEASE ${savepoint}`);
  }
}

const db = new Database(":memory:");
db.pragma("foreign_keys = ON");
db.exec(readFileSync(join(process.cwd(), "lib", "schema.sql"), "utf8"));
// Same staff definition/index as the migration in lib/migrations.ts.
db.exec(`CREATE TABLE IF NOT EXISTS staff (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 email TEXT NOT NULL COLLATE NOCASE UNIQUE,
 password TEXT NOT NULL,
 is_active INTEGER NOT NULL DEFAULT 1 CHECK(is_active IN (0,1)),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
); CREATE INDEX IF NOT EXISTS idx_staff_active ON staff(is_active);`);

const tables = ["users", "staff"] as const;
type Table = typeof tables[number];
const allColumns: Record<Table, string[]> = {
  users: ["id", "name", "email", "password", "created_at", "updated_at"],
  staff: ["id", "name", "email", "password", "is_active", "created_at", "updated_at"],
};
let sequence = 0;
function freshEmail() { return `fulltest-${++sequence}@example.test`; }
function validDefaults(table: Table) {
  return table === "users"
    ? { id: undefined, name: "Valid User", email: freshEmail(), password: "hashed_password", created_at: undefined, updated_at: undefined }
    : { id: undefined, name: "Valid Staff", email: freshEmail(), password: "hashed_password", is_active: 1, created_at: undefined, updated_at: undefined };
}
function insert(table: Table, overrideColumn: string, value: unknown, useDefault = false) {
  const row: Record<string, unknown> = validDefaults(table);
  if (useDefault) delete row[overrideColumn]; else row[overrideColumn] = value;
  const cols = Object.keys(row).filter(k => row[k] !== undefined);
  const vals: any[] = cols.map(k => row[k]);
  const sql = `INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`;
  db.prepare(sql).run(...vals);
}

log("TREDO USER + STAFF — FULL ATTRIBUTE TEST LOG");
log(`Started: ${new Date().toISOString()}`);
log("Database: isolated in-memory SQLite; project database is untouched");
log("Schema: lib/schema.sql + staff table definition from lib/migrations.ts");
log("Each column runs all 10 test-template categories.");
log("=".repeat(125));

// 10 categories for every attribute. Expected values are based on the actual SQLite schema.
for (const table of tables) {
  for (const column of allColumns[table]) {
    const isName = column === "name";
    const isEmail = column === "email";
    const isPassword = column === "password";
    const isId = column === "id";
    const isActive = table === "staff" && column === "is_active";
    const isTimestamp = column === "created_at" || column === "updated_at";

    let cases: Array<{ category: string; value: unknown; expected: "ACCEPT" | "REJECT"; defaultValue?: boolean }>;
    if (isName) {
      cases = [
        { category: "Extreme Min", value: "", expected: "REJECT" },
        { category: "Min -1", value: "", expected: "REJECT" },
        { category: "Min (Boundary)", value: "A", expected: "ACCEPT" },
        { category: "Min +1", value: "AB", expected: "ACCEPT" },
        { category: "Max -1", value: "N".repeat(99), expected: "ACCEPT" },
        { category: "Max (Boundary)", value: "X".repeat(100), expected: "ACCEPT" },
        { category: "Max +1", value: "Y".repeat(101), expected: "REJECT" },
        { category: "Mid", value: "M".repeat(50), expected: "ACCEPT" },
        { category: "Extreme Max", value: "Z".repeat(500), expected: "REJECT" },
        { category: "Invalid data type", value: 123, expected: "ACCEPT" },
      ];
    } else if (isActive) {
      cases = [
        { category: "Extreme Min", value: -999, expected: "REJECT" },
        { category: "Min -1", value: -1, expected: "REJECT" },
        { category: "Min (Boundary)", value: 0, expected: "ACCEPT" },
        { category: "Min +1", value: 1, expected: "ACCEPT" },
        { category: "Max -1", value: 0, expected: "ACCEPT" },
        { category: "Max (Boundary)", value: 1, expected: "ACCEPT" },
        { category: "Max +1", value: 2, expected: "REJECT" },
        { category: "Mid", value: 0, expected: "ACCEPT" },
        { category: "Extreme Max", value: 999, expected: "REJECT" },
        { category: "Invalid data type", value: "active", expected: "REJECT" },
      ];
    } else if (isId) {
      cases = [
        { category: "Extreme Min", value: -2147483648, expected: "REJECT" },
        { category: "Min -1", value: -1, expected: "REJECT" },
        { category: "Min (Boundary)", value: 1, expected: "ACCEPT" },
        { category: "Min +1", value: 2, expected: "ACCEPT" },
        { category: "Max -1", value: 2147483646, expected: "ACCEPT" },
        { category: "Max (Boundary)", value: 2147483647, expected: "ACCEPT" },
        { category: "Max +1", value: 2147483648, expected: "REJECT" },
        { category: "Mid", value: 100000, expected: "ACCEPT" },
        { category: "Extreme Max", value: 9007199254740991, expected: "REJECT" },
        { category: "Invalid data type", value: "not-an-integer", expected: "REJECT" },
      ];
    } else if (isEmail) {
      cases = [
        { category: "Extreme Min", value: "", expected: "REJECT" },
        { category: "Min -1", value: "", expected: "REJECT" },
        { category: "Min (Boundary)", value: "a", expected: "ACCEPT" },
        { category: "Min +1", value: "ab", expected: "ACCEPT" },
        { category: "Max -1", value: "e".repeat(254), expected: "ACCEPT" },
        { category: "Max (Boundary)", value: "f".repeat(255), expected: "ACCEPT" },
        { category: "Max +1", value: "g".repeat(256), expected: "REJECT" },
        { category: "Mid", value: "mid@example.test", expected: "ACCEPT" },
        { category: "Extreme Max", value: "h".repeat(1000), expected: "REJECT" },
        { category: "Invalid data type", value: 123, expected: "ACCEPT" },
      ];
    } else if (isPassword) {
      cases = [
        { category: "Extreme Min", value: "", expected: "REJECT" },
        { category: "Min -1", value: "", expected: "REJECT" },
        { category: "Min (Boundary)", value: "x", expected: "ACCEPT" },
        { category: "Min +1", value: "xx", expected: "ACCEPT" },
        { category: "Max -1", value: "p".repeat(254), expected: "ACCEPT" },
        { category: "Max (Boundary)", value: "p".repeat(255), expected: "ACCEPT" },
        { category: "Max +1", value: "p".repeat(256), expected: "REJECT" },
        { category: "Mid", value: "hashed_password_value", expected: "ACCEPT" },
        { category: "Extreme Max", value: "p".repeat(1000), expected: "REJECT" },
        { category: "Invalid data type", value: 123, expected: "ACCEPT" },
      ];
    } else if (isTimestamp) {
      cases = [
        { category: "Extreme Min", value: "", expected: "REJECT" },
        { category: "Min -1", value: "", expected: "ACCEPT" },
        { category: "Min (Boundary)", value: "0", expected: "ACCEPT" },
        { category: "Min +1", value: "1", expected: "ACCEPT" },
        { category: "Max -1", value: "t".repeat(254), expected: "ACCEPT" },
        { category: "Max (Boundary)", value: "t".repeat(255), expected: "ACCEPT" },
        { category: "Max +1", value: "t".repeat(256), expected: "REJECT" },
        { category: "Mid", value: "2026-12-01T12:00:00.000Z", expected: "ACCEPT" },
        { category: "Extreme Max", value: "t".repeat(1000), expected: "REJECT" },
        { category: "Invalid data type", value: 123, expected: "ACCEPT" },
      ];
    } else {
      throw new Error(`No test case mapping for ${table}.${column}`);
    }

    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      const id = `${table === "users" ? "U" : "S"}-${column.toUpperCase()}-${String(i + 1).padStart(2, "0")}`;
      runTest(id, table, column, c.category, c.value, c.expected, () => {
        let thrown = false;
        try { insert(table, column, c.value); } catch { thrown = true; }
        if (c.expected === "ACCEPT" && thrown) throw new Error("SQLite rejected value");
        if (c.expected === "REJECT" && !thrown) throw new Error("SQLite accepted value");
      });
    }
  }
}

// Required-field NULL tests (NULL is distinct from an invalid data type).
for (const table of tables) {
  for (const column of ["name", "email", "password", "created_at", "updated_at"]) {
    runTest(`${table === "users" ? "U" : "S"}-${column.toUpperCase()}-NULL`, table, column, "Other test: required field NULL", null, "REJECT", () => {
      let threw = false;
      try { insert(table, column, null); } catch { threw = true; }
      if (!threw) throw new Error("NULL accepted for NOT NULL column");
    });
  }
}
runTest("S-IS_ACTIVE-NULL", "staff", "is_active", "Other test: required field NULL", null, "REJECT", () => {
  let threw = false;
  try { insert("staff", "is_active", null); } catch { threw = true; }
  if (!threw) throw new Error("NULL accepted for NOT NULL column");
});

// Email syntax is not enforced by these SQLite table constraints; application/API validation should reject it.
for (const table of tables) {
  runTest(`${table === "users" ? "U" : "S"}-EMAIL-FORMAT`, table, "email", "Other test: malformed email format", "not-an-email", "ACCEPT", () => {
    insert(table, "email", "not-an-email");
  });
}

// Explicit UNIQUE and COLLATE NOCASE tests for both email attributes.
for (const table of tables) {
  const email = `unique-${table}@example.test`;
  runTest(`${table === "users" ? "U" : "S"}-EMAIL-UNIQUE-01`, table, "email", "Other test: duplicate email", email, "REJECT", () => {
    insert(table, "email", email);
    let threw = false;
    try { insert(table, "email", email); } catch { threw = true; }
    if (!threw) throw new Error("duplicate email accepted");
  });
  runTest(`${table === "users" ? "U" : "S"}-EMAIL-UNIQUE-02`, table, "email", "Other test: duplicate email with different case", email.toUpperCase(), "REJECT", () => {
    insert(table, "email", email);
    let threw = false;
    try { insert(table, "email", email.toUpperCase()); } catch { threw = true; }
    if (!threw) throw new Error("case-insensitive duplicate accepted");
  });
}

// Verify generated primary keys and default timestamp values (default/omitted field tests).
for (const table of tables) {
  for (const column of ["id", "created_at", "updated_at"]) {
    runTest(`${table === "users" ? "U" : "S"}-${column.toUpperCase()}-DEFAULT`, table, column, "Other test: omitted/default value", undefined, "ACCEPT", () => {
      insert(table, column, undefined, true);
      const row = db.prepare(`SELECT ${column} FROM ${table} ORDER BY rowid DESC LIMIT 1`).get() as Record<string, unknown>;
      if (row[column] === null || row[column] === undefined || row[column] === "") throw new Error(`${column} default not populated`);
      if (column === "id" && (!Number.isInteger(row[column]) || Number(row[column]) <= 0)) throw new Error("ID not auto-generated positive integer");
    });
  }
}

log("=".repeat(125));
log(`SUMMARY: ${passed} PASSED, ${failed} FAILED, ${passed + failed} TOTAL`);
log(`Finished: ${new Date().toISOString()}`);
writeFileSync(logPath, logLines.join("\n") + "\n", "utf8");
log(`Log saved to: ${logPath}`);
db.close();
if (failed > 0) process.exitCode = 1;
