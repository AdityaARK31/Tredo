import Database from "better-sqlite3";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runMigrations } from "@/lib/migrations";

const dataDirectory = join(process.cwd(), "data");
export const databasePath = join(dataDirectory, "tredo.sqlite");

declare global {
  var tredoDatabase: Database.Database | undefined;
}

function openDatabase() {
  mkdirSync(dataDirectory, { recursive: true });
  const database = new Database(databasePath);
  database.pragma("foreign_keys = ON");
  database.pragma("journal_mode = WAL");
  database.pragma("busy_timeout = 5000");
  database.exec(readFileSync(join(process.cwd(), "lib", "schema.sql"), "utf8"));
  runMigrations(database, databasePath);
  return database;
}

export function getDb() {
  globalThis.tredoDatabase ??= openDatabase();
  return globalThis.tredoDatabase;
}

export function isDatabaseId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
}

export function isUniqueConstraintError(error: unknown) {
  return error instanceof Error && "code" in error && String(error.code).startsWith("SQLITE_CONSTRAINT_UNIQUE");
}
