const mongoose = require("mongoose");
let connecting;
module.exports = async function connectDB() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required");
  if (!process.env.MONGODB_URI) {
    if (!process.env.DATABASE_URL)
      throw new Error("A database URL is required");
    return require("./postgres").connectPostgres();
  }
  if (mongoose.connection.readyState === 1) return;
  connecting ??= mongoose
    .connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 6000,
      maxPoolSize: 5,
    })
    .finally(() => {
      connecting = undefined;
    });
  await connecting;
};
