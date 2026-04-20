const mongoose = require("mongoose");

const SearchSchema = new mongoose.Schema({
  username: { type: String, required: true },
  searchedAt: { type: Date, default: Date.now },
  repoCount: Number,
  followerCount: Number,
  location: String,
});

const Search = mongoose.model("Search", SearchSchema);
module.exports = { Search };