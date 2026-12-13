import { MongoClient } from "mongodb";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, ".env") });

if (!process.env.MONGO_URI) {
  throw new Error("MONGO_URI is missing. Check server/.env");
}

const client = new MongoClient(process.env.MONGO_URI);
let db;

// Optional second connection using a MongoDB user with the "read" role only
const readClient = process.env.READONLY_MONGO_URI
  ? new MongoClient(process.env.READONLY_MONGO_URI)
  : null;
let readDb;

export async function connectDB() {
  if (db) return db;
  await client.connect();
  db = client.db(process.env.DB_NAME);
  console.log("Connected to MongoDB:", process.env.DB_NAME);

  if (readClient) {
    await readClient.connect();
    readDb = readClient.db(process.env.DB_NAME);
    console.log("Connected with read-only user for reports");
  }
  return db;
}

export function getDb() {
  if (!db) throw new Error("Database not connected. Call connectDB() first.");
  return db;
}

// Used by reports: read-only user if configured, otherwise the normal db
export function getReadDb() {
  return readDb || getDb();
}

export function getClient() {
  return client;
}