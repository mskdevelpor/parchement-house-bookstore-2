import express from "express";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = express.Router();

// GET /api/books?page=1&limit=20&author=...&category=...&minPrice=...&maxPrice=...
router.get("/", async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit) || 20, 1), 100);

    // Build the filter from the query string
    const filter = {};
    if (req.query.author) filter.author = req.query.author;
    if (req.query.category) filter.category = req.query.category;
    if (req.query.minPrice || req.query.maxPrice) {
      filter.price = {};
      if (req.query.minPrice) filter.price.$gte = Number(req.query.minPrice);
      if (req.query.maxPrice) filter.price.$lte = Number(req.query.maxPrice);
    }

    const books = getDb().collection("books");

    const [data, total] = await Promise.all([
      books
        .find(filter, {
          // PROJECTION: return only the fields the list page needs
          projection: { title: 1, author: 1, category: 1, price: 1, stock: 1 },
        })
        .sort({ _id: 1 })               // stable order so pages don't overlap
        .skip((page - 1) * limit)       // PAGINATION
        .limit(limit)
        .toArray(),
      books.countDocuments(filter),
    ]);

    res.json({
      data,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/books/:id  (full details of one book)
router.get("/:id", async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid book id" });
    }
    const book = await getDb()
      .collection("books")
      .findOne({ _id: new ObjectId(req.params.id) });
    if (!book) return res.status(404).json({ error: "Book not found" });
    res.json(book);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/books  (will become admin-only in Step 4)
router.post("/", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { title, author, category, price, stock, year } = req.body;

    const doc = {
      title,
      author,
      category,
      price: Number(price),
      stock: Number(stock),
    };
    if (year) doc.year = Number(year);

    const result = await getDb().collection("books").insertOne(doc);
    res.status(201).json({ _id: result.insertedId });
  } catch (err) {
    // 121 = MongoDB's "Document failed validation" (feature 1)
    if (err.code === 121) {
      return res.status(400).json({
        error: "Document failed validation",
        details: err.errInfo?.details,
      });
    }
    res.status(500).json({ error: err.message });
  }
});
// PUT /api/books/:id  (admin only)
router.put("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid book id" });
    }
    const { title, author, category, price, stock } = req.body;
    const update = {};
    if (title !== undefined) update.title = title;
    if (author !== undefined) update.author = author;
    if (category !== undefined) update.category = category;
    if (price !== undefined) update.price = Number(price);
    if (stock !== undefined) update.stock = Number(stock);

    const result = await getDb()
      .collection("books")
      .updateOne({ _id: new ObjectId(req.params.id) }, { $set: update });

    if (result.matchedCount === 0) return res.status(404).json({ error: "Book not found" });
    res.json({ updated: true });
  } catch (err) {
    if (err.code === 121) return res.status(400).json({ error: "Document failed validation" });
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/books/:id  (admin only)
router.delete("/:id", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: "Invalid book id" });
    }
    const result = await getDb()
      .collection("books")
      .deleteOne({ _id: new ObjectId(req.params.id) });
    if (result.deletedCount === 0) return res.status(404).json({ error: "Book not found" });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;