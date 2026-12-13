import bcrypt from "bcryptjs";
import { faker } from "@faker-js/faker";
import { connectDB, getClient } from "./db.js";

const db = await connectDB();
const books = db.collection("books");
const users = db.collection("users");

await books.deleteMany({});
await users.deleteMany({});

// ---------- Users (needed for feature 7: access control) ----------
await users.insertMany([
  {
    name: "Admin",
    email: "admin@bookstore.com",
    password: await bcrypt.hash("admin123", 10),
    role: "admin",
  },
  {
    name: "Ali",
    email: "user@bookstore.com",
    password: await bcrypt.hash("user123", 10),
    role: "user",
  },
]);

// ---------- Books (feature 8: large data) ----------
const categories = ["Poetry", "Fiction", "History", "Science", "Religion", "Biography", "Technology", "Children"];

// A few fixed books for demos (AI search, concurrency test)
const demoBooks = [
  { title: "Bang-e-Dra", author: "Allama Iqbal", category: "Poetry", year: 1924, price: 450, stock: 20 },
  { title: "Bal-e-Jibril", author: "Allama Iqbal", category: "Poetry", year: 1935, price: 400, stock: 15 },
  { title: "Zarb-e-Kalim", author: "Allama Iqbal", category: "Poetry", year: 2012, price: 380, stock: 10 },
  { title: "Last Copy Special", author: "Demo Author", category: "Fiction", year: 2020, price: 500, stock: 1 },
];

const TOTAL = 10000;
const BATCH = 1000;

await books.insertMany(demoBooks);

for (let i = 0; i < TOTAL; i += BATCH) {
  const batch = [];
  for (let j = 0; j < BATCH; j++) {
    batch.push({
      title: faker.book.title(),
      author: faker.person.fullName(),
      category: faker.helpers.arrayElement(categories),
      year: faker.number.int({ min: 1980, max: 2025 }),
      price: faker.number.int({ min: 100, max: 3000 }),
      stock: faker.number.int({ min: 0, max: 100 }),
    });
  }
  await books.insertMany(batch);
  console.log(`Inserted ${i + BATCH} / ${TOTAL}`);
}

console.log("Total books in DB:", await books.countDocuments());
console.log("Login: admin@bookstore.com / admin123   |   user@bookstore.com / user123");

await getClient().close();