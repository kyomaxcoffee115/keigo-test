import { openDatabase } from "./database.js";

const database = openDatabase();
database.close();
console.log("CINEGU SQLite schema is ready.");
