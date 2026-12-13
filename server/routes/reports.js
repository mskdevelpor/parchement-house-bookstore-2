import express from "express";
import { getReadDb } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = express.Router();

// All reports are admin only
router.use(requireAuth, requireRole("admin"));

// Sales per category: $unwind, $lookup, $group, $sort
router.get("/sales-by-category", async (req, res) => {
  try {
    const data = await getReadDb()
      .collection("orders")
      .aggregate([
        { $unwind: "$items" },
        {
          $lookup: {
            from: "books",
            localField: "items.bookId",
            foreignField: "_id",
            as: "book",
          },
        },
        { $unwind: "$book" },
        {
          $group: {
            _id: "$book.category",
            unitsSold: { $sum: "$items.qty" },
            revenue: { $sum: { $multiply: ["$items.price", "$items.qty"] } },
          },
        },
        { $sort: { revenue: -1 } },
      ])
      .toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Top 10 selling books: $unwind, $group, $sort, $limit, $lookup
router.get("/top-books", async (req, res) => {
  try {
    const data = await getReadDb()
      .collection("orders")
      .aggregate([
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.bookId",
            title: { $first: "$items.title" },
            unitsSold: { $sum: "$items.qty" },
          },
        },
        { $sort: { unitsSold: -1 } },
        { $limit: 10 },
        {
          $lookup: {
            from: "books",
            localField: "_id",
            foreignField: "_id",
            as: "book",
          },
        },
        { $unwind: "$book" },
        {
          $project: {
            _id: 0,
            title: 1,
            unitsSold: 1,
            author: "$book.author",
            stockLeft: "$book.stock",
          },
        },
      ])
      .toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Revenue per day: $match, $group, $sort
router.get("/revenue-by-day", async (req, res) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days) || 30, 1), 365);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const data = await getReadDb()
      .collection("orders")
      .aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            orders: { $sum: 1 },
            revenue: { $sum: "$total" },
          },
        },
        { $sort: { _id: 1 } },
      ])
      .toArray();
    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;