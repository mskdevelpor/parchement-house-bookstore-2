import express from "express";
import { getDb } from "../db.js";

const router = express.Router();

const NUMBER_FIELDS = ["year", "price"];
const STRING_FIELDS = ["title", "author", "category"];
const NUMBER_OPS = ["$gt", "$gte", "$lt", "$lte", "$eq"];

const PROMPT = `Convert the user's book search into a JSON filter for a MongoDB "books" collection.
Fields: title (string), author (string), category (string), year (number), price (number).
Allowed operators: $gt, $gte, $lt, $lte, $eq for numbers; $regex for text fields.
Return ONLY a JSON object, no explanation, no markdown.
Example: "books by Iqbal after 2010 under 500" ->
{"author":{"$regex":"Iqbal"},"year":{"$gt":2010},"price":{"$lt":500}}`;

async function callLLM(userText) {
  const model = process.env.AI_MODEL || "gemini-2.5-flash";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.AI_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${PROMPT}\n\nUser search: ${userText}` }] }],
      generationConfig: { responseMimeType: "application/json", temperature: 0 },
    }),
  });

  if (!response.ok) throw new Error("AI request failed: " + response.status);
  const data = await response.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

// SAFETY: never run raw LLM output. Keep only known fields and operators.
function sanitize(raw) {
  const filter = {};
  if (!raw || typeof raw !== "object") return filter;

  for (const field of STRING_FIELDS) {
    const v = raw[field];
    if (typeof v === "string") {
      filter[field] = { $regex: escapeRegex(v), $options: "i" };
    } else if (v && typeof v === "object" && typeof v.$regex === "string") {
      filter[field] = { $regex: escapeRegex(v.$regex), $options: "i" };
    }
  }

  for (const field of NUMBER_FIELDS) {
    const v = raw[field];
    if (typeof v === "number") {
      filter[field] = { $eq: v };
    } else if (v && typeof v === "object") {
      const clean = {};
      for (const op of NUMBER_OPS) {
        if (typeof v[op] === "number") clean[op] = v[op];
      }
      if (Object.keys(clean).length) filter[field] = clean;
    }
  }
  return filter;
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 60);
}

// Fallback when the AI fails: plain keyword search on title and author
function keywordFilter(text) {
  const word = escapeRegex(text.trim());
  return { $or: [{ title: { $regex: word, $options: "i" } }, { author: { $regex: word, $options: "i" } }] };
}

// POST /api/ai/search   body: { query: "books by Iqbal after 2010" }
router.post("/search", async (req, res) => {
  const query = (req.body.query || "").toString().trim();
  if (!query) return res.status(400).json({ error: "Search text is required" });

  let filter;
  let mode = "ai";

  try {
    filter = sanitize(await callLLM(query));
    if (Object.keys(filter).length === 0) throw new Error("Empty filter");
  } catch (err) {
    console.log("AI search fallback:", err.message);
    filter = keywordFilter(query);
    mode = "keyword-fallback";
  }

  try {
    const books = await getDb()
      .collection("books")
      .find(filter, { projection: { title: 1, author: 1, category: 1, year: 1, price: 1, stock: 1 } })
      .limit(50)
      .toArray();

    res.json({ mode, filter, count: books.length, data: books });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;