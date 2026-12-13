import { connectDB, getClient } from "./db.js";

const db = await connectDB();
const books = db.collection("books");

const query = { author: "Allama Iqbal" };

function summarize(label, explain) {
  const stats = explain.executionStats;
  const plan = JSON.stringify(explain.queryPlanner.winningPlan);
  return {
    Scenario: label,
    "Plan": plan.includes("IXSCAN") ? "IXSCAN (index)" : "COLLSCAN (full scan)",
    "totalDocsExamined": stats.totalDocsExamined,
    "totalKeysExamined": stats.totalKeysExamined,
    "nReturned": stats.nReturned,
    "executionTimeMillis": stats.executionTimeMillis,
  };
}

// 1) BEFORE: make sure the author index does not exist
await books.dropIndex("author_1").catch(() => {});
const before = await books.find(query).explain("executionStats");

// 2) Add the index
await books.createIndex({ author: 1 });

// 3) AFTER
const after = await books.find(query).explain("executionStats");

console.table([summarize("BEFORE index", before), summarize("AFTER index", after)]);

await getClient().close();