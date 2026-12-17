require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const sqlite3 = require("sqlite3").verbose();
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";

if (!process.env.SESSION_SECRET || !process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
  console.error("Missing SESSION_SECRET, ADMIN_EMAIL, or ADMIN_PASSWORD in environment.");
  process.exit(1);
}
if (isProduction && process.env.ADMIN_PASSWORD === "ChangeThis-Immediately-123!") {
  console.error("Set a unique ADMIN_PASSWORD before production.");
  process.exit(1);
}

if (isProduction) app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: isProduction ? [] : null
    }
  }
}));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));

const db = new sqlite3.Database(path.join(__dirname, "globex.sqlite"));
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS transfers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mtcn TEXT UNIQUE NOT NULL,
    sender_first_name TEXT NOT NULL,
    sender_last_name TEXT,
    receiver_name TEXT NOT NULL,
    destination_country TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT NOT NULL,
    transaction_date TEXT,
    transaction_time TEXT,
    agent_id TEXT NOT NULL DEFAULT '228287',
    sender_address TEXT,
    sender_phone TEXT,
    sender_id_type TEXT,
    sender_id_number TEXT,
    purpose_of_transfer TEXT,
    payout_option TEXT NOT NULL DEFAULT 'Cash at agent location',
    receiver_address TEXT,
    receiver_phone TEXT,
    payout_location TEXT NOT NULL DEFAULT 'Pickup at any money exchange location',
    test_question TEXT NOT NULL DEFAULT 'Your pet name',
    test_answer TEXT NOT NULL DEFAULT 'Sweety',
    transfer_fee REAL NOT NULL DEFAULT 0,
    total_amount REAL,
    exchange_rate REAL,
    receiver_amount REAL,
    receiver_currency TEXT,
    status TEXT NOT NULL DEFAULT 'Processing',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
});

const run = (sql, params = []) => new Promise((resolve, reject) =>
  db.run(sql, params, function (err) { if (err) reject(err); else resolve({ id: this.lastID, changes: this.changes }); })
);
const get = (sql, params = []) => new Promise((resolve, reject) =>
  db.get(sql, params, (err, row) => err ? reject(err) : resolve(row))
);
const all = (sql, params = []) => new Promise((resolve, reject) =>
  db.all(sql, params, (err, rows) => err ? reject(err) : resolve(rows))
);

app.use(session({
  store: new SQLiteStore({ db: "sessions.sqlite", dir: __dirname }),
  name: "globex_admin_session",
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: "strict",
    maxAge: 30 * 60 * 1000
  }
}));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: "draft-7", legacyHeaders: false });
const lookupLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: "draft-7", legacyHeaders: false });

async function ensureTransferColumns() {
  const columns = await all("PRAGMA table_info(transfers)");
  const present = new Set(columns.map(c => c.name));
  const additions = {
    transaction_date: "TEXT", transaction_time: "TEXT", agent_id: "TEXT NOT NULL DEFAULT '228287'",
    sender_address: "TEXT", sender_phone: "TEXT", sender_id_type: "TEXT", sender_id_number: "TEXT",
    purpose_of_transfer: "TEXT", payout_option: "TEXT NOT NULL DEFAULT 'Cash at agent location'",
    receiver_address: "TEXT", receiver_phone: "TEXT",
    payout_location: "TEXT NOT NULL DEFAULT 'Pickup at any money exchange location'",
    test_question: "TEXT NOT NULL DEFAULT 'Your pet name'", test_answer: "TEXT NOT NULL DEFAULT 'Sweety'",
    transfer_fee: "REAL NOT NULL DEFAULT 0", total_amount: "REAL", exchange_rate: "REAL",
    receiver_amount: "REAL", receiver_currency: "TEXT"
  };
  for (const [name, definition] of Object.entries(additions)) {
    if (!present.has(name)) await run(`ALTER TABLE transfers ADD COLUMN ${name} ${definition}`);
  }
}
async function ensureAdmin() {
  await ensureTransferColumns();
  const email = process.env.ADMIN_EMAIL.toLowerCase().trim();
  const existing = await get("SELECT id FROM admins WHERE email = ?", [email]);
  if (!existing) {
    const hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 12);
    await run("INSERT INTO admins (email, password_hash) VALUES (?, ?)", [email, hash]);
    console.log(`Created initial admin account: ${email}`);
  }
}
function requireAdmin(req, res, next) {
  if (!req.session.adminId) return res.status(401).json({ error: "Please sign in as an administrator." });
  next();
}
function cleanTransfer(row) {
  return {
    mtcn: row.mtcn,
    senderFirstName: row.sender_first_name,
    receiverName: row.receiver_name,
    destinationCountry: row.destination_country,
    amount: row.amount,
    currency: row.currency,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

app.post("/api/track", lookupLimiter, async (req, res) => {
  try {
    const mtcn = String(req.body.mtcn || "").trim().replace(/\s/g, "");
    const firstName = String(req.body.firstName || "").trim();
    if (!/^[A-Za-z0-9-]{6,20}$/.test(mtcn) || firstName.length < 1 || firstName.length > 60) {
      return res.status(404).json({ error: "We couldn’t find the transfer. Please check your details and try again." });
    }
    const row = await get(
      `SELECT mtcn, sender_first_name, receiver_name, destination_country, amount, currency, status, created_at, updated_at
       FROM transfers WHERE mtcn = ? AND lower(sender_first_name) = lower(?)`,
      [mtcn, firstName]
    );
    if (!row) return res.status(404).json({ error: "We couldn’t find the transfer. Please check your details and try again." });
    res.json({ transfer: cleanTransfer(row) });
  } catch {
    res.status(500).json({ error: "Something went wrong. Please try again later." });
  }
});

app.post("/api/admin/login", loginLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || "").toLowerCase().trim();
    const password = String(req.body.password || "");
    const admin = await get("SELECT id, email, password_hash FROM admins WHERE email = ?", [email]);
    if (!admin || !(await bcrypt.compare(password, admin.password_hash))) {
      return res.status(401).json({ error: "Email or password is incorrect." });
    }
    req.session.regenerate(err => {
      if (err) return res.status(500).json({ error: "Unable to start a secure session." });
      req.session.adminId = admin.id;
      req.session.adminEmail = admin.email;
      res.json({ email: admin.email });
    });
  } catch {
    res.status(500).json({ error: "Unable to sign in. Please try again." });
  }
});
app.post("/api/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("globex_admin_session", { httpOnly: true, sameSite: "strict", secure: isProduction });
    res.json({ ok: true });
  });
});
app.get("/api/admin/me", requireAdmin, (req, res) => res.json({ email: req.session.adminEmail }));
app.get("/api/admin/transfers", requireAdmin, async (req, res) => {
  try {
    const rows = await all("SELECT * FROM transfers ORDER BY datetime(created_at) DESC");
    res.json({ transfers: rows });
  } catch { res.status(500).json({ error: "Could not load transfers." }); }
});
app.post("/api/admin/transfers", requireAdmin, async (req, res) => {
  try {
    const t = req.body;
    const mtcn = String(t.mtcn || "").trim().replace(/\s/g, "");
    const first = String(t.senderFirstName || "").trim();
    const receiver = String(t.receiverName || "").trim();
    const country = String(t.destinationCountry || "").trim();
    const currency = String(t.currency || "").trim().toUpperCase();
    const receiverCurrency = String(t.receiverCurrency || "").trim().toUpperCase();
    const amount = Number(t.amount);
    const fee = Number(t.transferFee || 0);
    const rate = Number(t.exchangeRate);
    const status = String(t.status || "Processing");
    if (!/^[A-Za-z0-9-]{6,20}$/.test(mtcn) || !first || !receiver || !country ||
        !/^[A-Z]{3}$/.test(currency) || !/^[A-Z]{3}$/.test(receiverCurrency) ||
        !Number.isFinite(amount) || amount <= 0 || !Number.isFinite(fee) || fee < 0 ||
        !Number.isFinite(rate) || rate <= 0 ||
        !["Pending", "Processing", "On hold", "Available for pickup", "Paid", "Cancelled"].includes(status)) {
      return res.status(400).json({ error: "Please complete all required fields with valid values." });
    }
    const total = Number((amount + fee).toFixed(2));
    const receiverAmount = Number((amount * rate).toFixed(2));
    const saved = await run(
      `INSERT INTO transfers (
        mtcn, sender_first_name, sender_last_name, receiver_name, destination_country, amount, currency,
        transaction_date, transaction_time, agent_id, sender_address, sender_phone, sender_id_type,
        sender_id_number, purpose_of_transfer, payout_option, receiver_address, receiver_phone,
        payout_location, test_question, test_answer, transfer_fee, total_amount, exchange_rate,
        receiver_amount, receiver_currency, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '228287', ?, ?, ?, ?, ?, 'Cash at agent location', ?, ?, 'Pickup at any money exchange location', 'Your pet name', 'Sweety', ?, ?, ?, ?, ?, ?)`,
      [
        mtcn, first, String(t.senderLastName || "").trim(), receiver, country, amount, currency,
        String(t.transactionDate || ""), String(t.transactionTime || ""),
        String(t.senderAddress || ""), String(t.senderPhone || ""), String(t.senderIdType || ""),
        String(t.senderIdNumber || ""), String(t.purposeOfTransfer || ""),
        String(t.receiverAddress || ""), String(t.receiverPhone || ""),
        fee, total, rate, receiverAmount, receiverCurrency, status
      ]
    );
    res.status(201).json({ ok: true, id: saved.id, total, receiverAmount });
  } catch (err) {
    res.status(err.code === "SQLITE_CONSTRAINT" ? 409 : 500).json({
      error: err.code === "SQLITE_CONSTRAINT" ? "That MTCN already exists." : "Could not save the transfer."
    });
  }
});
app.patch("/api/admin/transfers/:id", requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body.status || "");
    if (!Number.isInteger(id) || !["Pending", "Processing", "On hold", "Available for pickup", "Paid", "Cancelled"].includes(status)) {
      return res.status(400).json({ error: "Invalid transfer or status." });
    }
    const result = await run("UPDATE transfers SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [status, id]);
    if (!result.changes) return res.status(404).json({ error: "Transfer not found." });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Could not update transfer." }); }
});
app.delete("/api/admin/transfers/:id", requireAdmin, async (req, res) => {
  try {
    const result = await run("DELETE FROM transfers WHERE id = ?", [Number(req.params.id)]);
    if (!result.changes) return res.status(404).json({ error: "Transfer not found." });
    res.json({ ok: true });
  } catch { res.status(500).json({ error: "Could not delete transfer." }); }
});

app.use("/admin", express.static(path.join(__dirname, "public", "admin")));
app.use(express.static(path.join(__dirname, "public")));
app.get("/health", (_req, res) => res.json({ status: "ok" }));
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Unexpected server error." });
});

ensureAdmin().then(() => {
  app.listen(PORT, () => console.log(`GlobeX running at http://localhost:${PORT}`));
}).catch(err => {
  console.error("Startup failed:", err);
  process.exit(1);
});
