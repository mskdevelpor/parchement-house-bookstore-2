import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { getDb } from "../db.js";

const router = express.Router();

function makeToken(user) {
  return jwt.sign(
    { id: user._id.toString(), role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

// POST /api/auth/register  (new accounts are always role "user")
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ error: "Name, email and a password of 6+ characters are required" });
    }

    const user = {
      name,
      email: email.toLowerCase(),
      password: await bcrypt.hash(password, 10),
      role: "user", // never trust a role sent by the client
    };

    const result = await getDb().collection("users").insertOne(user);
    user._id = result.insertedId;

    res.status(201).json({
      token: makeToken(user),
      user: { name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "Email already registered" }); // unique index
    if (err.code === 121) return res.status(400).json({ error: "Document failed validation" });
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await getDb()
      .collection("users")
      .findOne({ email: (email || "").toLowerCase() });

    // Same message for both cases so attackers can't tell which part was wrong
    if (!user || !(await bcrypt.compare(password || "", user.password))) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    res.json({
      token: makeToken(user),
      user: { name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;