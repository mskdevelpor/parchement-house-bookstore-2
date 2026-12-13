import { connectDB, getClient } from "./db.js";

const db = await connectDB();

// Start clean so the validators are applied
for (const name of ["books", "users", "orders"]) {
  await db.collection(name).drop().catch(() => {});
}

// ---------- FEATURE 1: VALIDATION ----------
await db.createCollection("books", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["title", "author", "category", "price", "stock"],
      properties: {
        title: { bsonType: "string", minLength: 1, description: "title is required" },
        author: { bsonType: "string", minLength: 1 },
        category: { bsonType: "string" },
        year: { bsonType: "int", minimum: 1000, maximum: 2100 },
        price: { bsonType: ["int", "double"], minimum: 0, description: "price must be >= 0" },
        stock: { bsonType: "int", minimum: 0, description: "stock must be an integer >= 0" },
      },
    },
  },
  validationLevel: "strict",
  validationAction: "error",
});

await db.createCollection("users", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["name", "email", "password", "role"],
      properties: {
        name: { bsonType: "string" },
        email: { bsonType: "string", pattern: "^.+@.+\\..+$" },
        password: { bsonType: "string" },
        role: { enum: ["admin", "user"] },
      },
    },
  },
});

await db.createCollection("orders", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["userId", "items", "total", "createdAt"],
      properties: {
        items: { bsonType: "array", minItems: 1 },
        total: { bsonType: ["int", "double"], minimum: 0 },
        createdAt: { bsonType: "date" },
      },
    },
  },
});

// ---------- FEATURE 2: INDEXES ----------
await db.collection("books").createIndex({ author: 1 });                // single-field
await db.collection("books").createIndex({ category: 1, price: 1 });    // compound
await db.collection("users").createIndex({ email: 1 }, { unique: true }); // unique
await db.collection("orders").createIndex({ userId: 1, createdAt: -1 });

console.log("Collections, validators and indexes created.");
console.log("Books indexes:", (await db.collection("books").indexes()).map((i) => i.name));

await getClient().close();