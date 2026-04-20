# GitHub Activity Visualizer

Tech stack: React · Node/Express · MongoDB · Socket.IO · Leaflet

---

## Project Structure

```
github-visualizer/
├── backend/
│   ├── server.js       ← Express + Socket.IO + GitHub API + MongoDB
│   ├── models.js       ← Mongoose schema (Search history)
│   ├── .env            ← Config (Mongo URI, GitHub token, port)
│   └── package.json
└── frontend/
    ├── src/
    │   ├── App.js      ← All React components
    │   ├── App.css     ← Styles
    │   └── index.js
    ├── public/
    │   └── index.html
    └── package.json
```

---

## Setup & Run

### Prerequisites
- Node.js 18+
- MongoDB running locally (`mongod`)

### 1. Backend

```bash
cd backend
npm install
# Edit .env — add your GitHub Personal Access Token (optional but recommended)
# Get one at: https://github.com/settings/tokens (no scopes needed for public data)
npm start
# Server runs on http://localhost:5000
```

### 2. Frontend

```bash
cd frontend
npm install
npm start
# App opens at http://localhost:3000
```

Both must run at the same time (two terminals).

---

## Features

- **Search any GitHub user** → fetches profile + repos + events
- **Bar chart** — top repos by stars (Recharts)
- **Pie chart** — event type breakdown (Recharts)
- **Horizontal bar** — languages used (Recharts)
- **Leaflet map** — geocodes the user's location and pins it on OpenStreetMap
- **Activity feed** — last 15 public events
- **MongoDB** — stores every search (username, repo count, followers, location, timestamp)
- **Socket.IO** — real-time toast notification when any connected client searches a user; also emits live activity updates

---

## API Endpoints (Backend)

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/user/:username` | Profile + repos (saves to DB, emits socket event) |
| GET | `/api/user/:username/events` | Recent public events |
| GET | `/api/searches` | Search history from MongoDB |

## Socket Events

| Event | Direction | Payload |
|-------|-----------|---------|
| `new_search` | Server → Client | `{ username, at }` |
| `watch_user` | Client → Server | `{ username }` |
| `activity_update` | Server → Client | `{ username, events }` |
