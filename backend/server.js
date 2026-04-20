require("dotenv").config();
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const mongoose = require("mongoose");
const fetch = require("node-fetch");
const { Search } = require("./models");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "http://localhost:3000", methods: ["GET", "POST"] },
});

app.use(cors({ origin: "http://localhost:3000" }));
app.use(express.json());

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => console.error("❌ MongoDB error:", err));

async function ghFetch(url) {
  const ghHeaders = {
    Accept: "application/vnd.github+json",
    "User-Agent": "GitHub-Visualizer-App",
    ...(process.env.GITHUB_TOKEN && process.env.GITHUB_TOKEN !== "optional_but_recommended"
      ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
      : {}),
  };

  const res = await fetch(url, { headers: ghHeaders });
  
  if (res.status === 404) throw new Error("User not found on GitHub");
  if (res.status === 401 || res.status === 403) throw new Error("GitHub API Rate limit or Auth error");
  if (!res.ok) throw new Error(`GitHub API error: ${res.status}`);
  
  return res.json();
}

app.get("/api/user/:username", async (req, res) => {
  const { username } = req.params;
  try {
    const [user, repos] = await Promise.all([
      ghFetch(`https://api.github.com/users/${username}`),
      ghFetch(`https://api.github.com/users/${username}/repos?per_page=100&sort=updated`),
    ]);

    await Search.findOneAndUpdate(
      { username },
      {
        username,
        repoCount: user.public_repos,
        followerCount: user.followers,
        location: user.location || "Unknown",
        searchedAt: new Date(),
      },
      { upsert: true, new: true }
    );

    io.emit("new_search", { username, at: new Date().toISOString() });
    res.json({ user, repos });
  } catch (err) {
    console.error("Search Error:", err.message);
    res.status(err.message === "User not found on GitHub" ? 404 : 500).json({ error: err.message });
  }
});

app.get("/api/user/:username/events", async (req, res) => {
  const { username } = req.params;
  try {
    const events = await ghFetch(`https://api.github.com/users/${username}/events/public?per_page=50`);
    res.json(events);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/api/searches", async (req, res) => {
  try {
    const searches = await Search.find().sort({ searchedAt: -1 }).limit(20);
    res.json(searches);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

io.on("connection", (socket) => {
  console.log("⚓ Client connected:", socket.id);
  socket.on("disconnect", () => console.log("👋 Client disconnected"));
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));