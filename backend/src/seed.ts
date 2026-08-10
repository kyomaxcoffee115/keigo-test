import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import type { AppDatabase } from "./database.js";

interface CsvItem {
  id: number;
  name: string;
  price: number;
  comment: string;
  createdAt: string;
}

const SEEDED_LOCATIONS = [
  { id: 1, name: "倉庫 A", genre: "warehouse", icon: "box" },
  { id: 2, name: "オフィス", genre: "office", icon: "office" },
  { id: 3, name: "備品棚", genre: "shelf", icon: "shelf" },
];

const INITIAL_LOCATION_IDS = new Map<number, number | null>([
  [1, 1],
  [2, 2],
  [3, 3],
  [4, 2],
  [5, 1],
  [6, 1],
  [7, 3],
  [8, null],
]);
const INITIAL_FAVORITES = new Set([1, 2, 5]);

const parseCsvLine = (line: string): string[] => {
  const values: string[] = [];
  let value = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      values.push(value);
      value = "";
    } else {
      value += character;
    }
  }
  values.push(value);
  return values;
};

export const readSampleItems = (csvPath: string): CsvItem[] => {
  const lines = readFileSync(csvPath, "utf8").trim().split(/\r?\n/);
  return lines.slice(1).map((line) => {
    const [id, name, price, comment, createdAt] = parseCsvLine(line);
    if (
      !id ||
      name === undefined ||
      !price ||
      comment === undefined ||
      !createdAt
    ) {
      throw new Error(`サンプルCSVの行が正しくありません: ${line}`);
    }
    return { id: Number(id), name, price: Number(price), comment, createdAt };
  });
};

export interface SeedResult {
  seeded: boolean;
  itemCount: number;
  locationCount: number;
}

export const seedDatabase = (
  database: AppDatabase,
  csvPath = resolve(import.meta.dirname, "../../docs/sample-data.csv"),
): SeedResult => {
  const itemCount = Number(
    database.prepare("SELECT COUNT(*) AS count FROM items").get()?.count ?? 0,
  );
  const locationCount = Number(
    database.prepare("SELECT COUNT(*) AS count FROM locations").get()?.count ??
      0,
  );
  if (itemCount > 0 || locationCount > 0)
    return { seeded: false, itemCount, locationCount };

  const sampleItems = readSampleItems(csvPath);
  database.exec("BEGIN IMMEDIATE");
  try {
    const insertLocation = database.prepare(`
      INSERT INTO locations (id, name, genre, icon, created_at)
      VALUES (?, ?, ?, ?, '2026-01-01T00:00:00Z')
    `);
    for (const location of SEEDED_LOCATIONS) {
      insertLocation.run(
        location.id,
        location.name,
        location.genre,
        location.icon,
      );
    }

    const insertItem = database.prepare(`
      INSERT INTO items (id, name, price, comment, is_favorite, location_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of sampleItems) {
      insertItem.run(
        item.id,
        item.name,
        item.price,
        item.comment,
        INITIAL_FAVORITES.has(item.id) ? 1 : 0,
        INITIAL_LOCATION_IDS.get(item.id) ?? null,
        item.createdAt,
      );
    }
    const insertBalance = database.prepare(
      "INSERT INTO inventory_balances (item_id, location_id, quantity) VALUES (?, ?, 1)",
    );
    const insertOpening = database.prepare(
      "INSERT INTO stock_movements (item_id, movement_type, quantity, to_location_id, reason) VALUES (?, 'opening', 1, ?, '初期サンプル在庫')",
    );
    for (const item of sampleItems) {
      const locationId = INITIAL_LOCATION_IDS.get(item.id);
      if (!locationId) continue;
      insertBalance.run(item.id, locationId);
      insertOpening.run(item.id, locationId);
    }
    database.exec("COMMIT");
    return {
      seeded: true,
      itemCount: sampleItems.length,
      locationCount: SEEDED_LOCATIONS.length,
    };
  } catch (error) {
    database.exec("ROLLBACK");
    throw error;
  }
};
