import { openDatabase } from "./database.js";
import { SAMPLE_PASSWORD, seedOperationalData } from "./operationalSeed.js";

const database = openDatabase();

try {
  const counts = await seedOperationalData(database);
  console.log("Operational sample data is ready:", counts);
  console.log("Demo users: demo_admin / demo_operator / demo_viewer");
  console.log(`Demo password: ${SAMPLE_PASSWORD}`);
} finally {
  database.close();
}
