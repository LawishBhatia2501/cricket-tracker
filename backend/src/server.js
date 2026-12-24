const helmet = require("helmet");
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const dotenv = require("dotenv");
const jwt = require("jsonwebtoken");
dotenv.config();
const connectDB = require("./config/db");
const setupSockets = require("./sockets/matchSocket");

const app = express();
app.use(helmet());
if (process.env.VERCEL) app.set("trust proxy", 1);
const allowedOrigins = process.env.CLIENT_ORIGIN
  ? process.env.CLIENT_ORIGIN.split(",").map((s) => s.trim())
  : ["http://localhost:5173"];
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/cricket", require("./routes/cricket"));
app.use(async (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Storage startup failed", error.name);
    res.status(503).json({ success: false, message: "Storage unavailable" });
  }
});
app.get(["/health", "/api/health"], async (req, res) => {
  const ok = process.env.MONGODB_URI
    ? require("mongoose").connection.readyState === 1
    : await require("./config/postgres").postgresReady();
  res
    .status(ok ? 200 : 503)
    .json({
      success: ok,
      service: "crictrack",
      database: ok ? "connected" : "unavailable",
    });
});
app.use("/api/events", require("./routes/events"));
app.use(
  "/api/quick",
  require("express-rate-limit").rateLimit({ windowMs: 60000, limit: 8 }),
  require("./routes/quick"),
);

const playerRoutes = require("./routes/playerRoutes");
const authRoutes = require("./routes/authRoutes");
const groupRoutes = require("./routes/groupRoutes");
const matchRoutes = require("./routes/matchRoutes");

app.use("/api/auth", authRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/match", matchRoutes);
app.use("/api/players", playerRoutes);

module.exports = app;
if (require.main === module && !process.env.VERCEL) {
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
    },
  });

  // JWT authentication middleware for Socket.IO
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error("Unauthorized: token missing"));
      }

      if (!process.env.JWT_SECRET) {
        return next(new Error("JWT_SECRET is not configured"));
      }

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = decoded;
      next();
    } catch (error) {
      next(new Error("Unauthorized: invalid token"));
    }
  });

  setupSockets(io);

  io.on("connection", (socket) => {
    console.log("New client connected: " + socket.id);

    socket.on("disconnect", () => {
      console.log("Client disconnected: " + socket.id);
    });
  });

  const PORT = process.env.PORT || 5000;
  connectDB()
    .then(() => {
      server.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`);
      });
    })
    .catch((error) => {
      console.error("Server startup failed:", error.message);
      process.exit(1);
    });
}
