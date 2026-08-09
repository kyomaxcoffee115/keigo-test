import { openDatabase } from "./database.js";
import { seedDatabase } from "./seed.js";

const database = openDatabase();

try {
  const result = seedDatabase(database);
  console.log(
    result.seeded
      ? `Database initialized with ${result.itemCount} items and ${result.locationCount} locations.`
      : `Database already contains data (${result.itemCount} items, ${result.locationCount} locations); seeding skipped.`,
  );
} finally {
  database.close();
}
