import express from "express";
import { ObjectId } from "mongodb";
import { getDb, getClient } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = express.Router();

class StockError extends Error {}

// POST /api/orders   body: { items: [{ bookId, qty }] }
router.post("/", requireAuth, async (req, res) => {
  const { items } = req.body;

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "Order must have at least one item" });
  }
  for (const it of items) {
    if (!ObjectId.isValid(it.bookId) || !Number.isInteger(it.qty) || it.qty < 1) {
      return res.status(400).json({ error: "Each item needs a valid bookId and a whole-number qty >= 1" });
    }
  }
  
  const clean = (v) => (typeof v === "string" ? v.trim().slice(0, 200) : "");
  const delivery = {
    name: clean(req.body.delivery?.name),
    phone: clean(req.body.delivery?.phone).replace(/[\s-]/g, ""),
    address: clean(req.body.delivery?.address),
    city: clean(req.body.delivery?.city),
  };
  if (delivery.name.length < 3 || !/^(\+92|0)3\d{9}$/.test(delivery.phone) || delivery.address.length < 10 || delivery.city.length < 2) {
    return res.status(400).json({ error: "Please enter a valid name, phone, address and city" });
  }
  const db = getDb();
  const session = getClient().startSession();
  let orderId;

  try {
    // FEATURE 5: TRANSACTION (all steps succeed together or none are saved)
    await session.withTransaction(async () => {
      const orderItems = [];
      let total = 0;

      for (const it of items) {
        const bookId = new ObjectId(it.bookId);

        // FEATURE 6: CONCURRENCY
        // Atomic conditional update: the stock check and the decrement happen
        // in one operation, so two buyers can never take the last copy.
        const updated = await db.collection("books").findOneAndUpdate(
          { _id: bookId, stock: { $gte: it.qty } },
          { $inc: { stock: -it.qty } },
          { session, returnDocument: "after", projection: { title: 1, price: 1, category: 1 } }
        );

        if (!updated) {
          // Throwing inside the transaction rolls back every earlier change
          throw new StockError("Not enough stock (or book not found) for item " + it.bookId);
        }

        total += updated.price * it.qty;
        orderItems.push({
          bookId,
          title: updated.title,
          category: updated.category,
          price: updated.price,
          qty: it.qty,
        });
      }

      const result = await db.collection("orders").insertOne(
        {
          userId: new ObjectId(req.user.id),
          items: orderItems,
          delivery,
          total,
          createdAt: new Date(),
        },
        { session }
      );
      orderId = result.insertedId;
    });

    res.status(201).json({ orderId, message: "Order placed" });
  } catch (err) {
    if (err instanceof StockError) {
      return res.status(409).json({ error: err.message, rolledBack: true });
    }
    res.status(500).json({ error: err.message });
  } finally {
    await session.endSession();
  }
});

// GET /api/orders/my  (the logged-in user's own orders)
router.get("/my", requireAuth, async (req, res) => {
  try {
    const orders = await getDb()
      .collection("orders")
      .find({ userId: new ObjectId(req.user.id) })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders  (admin: all recent orders)
router.get("/", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const orders = await getDb()
      .collection("orders")
      .find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;