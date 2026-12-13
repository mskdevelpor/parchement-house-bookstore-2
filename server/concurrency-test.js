const BASE = "http://localhost:5000/api";

async function post(path, body, token) {
  const res = await fetch(BASE + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

const login = await post("/auth/login", { email: "user@bookstore.com", password: "user123" });
const token = login.body.token;

const search = await fetch(`${BASE}/books?author=Demo Author`);
const book = (await search.json()).data[0];
console.log("Book:", book.title, "| stock:", book.stock);

const order = () => post("/orders", { items: [{ bookId: book._id, qty: 1 }] }, token);

// Two buyers at exactly the same time
const results = await Promise.all([order(), order()]);

results.forEach((r, i) => console.log(`Buyer ${i + 1}:`, r.status, r.body.message || r.body.error));