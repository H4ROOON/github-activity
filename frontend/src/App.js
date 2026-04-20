import React, { useState, useEffect, useCallback } from "react";
import { io } from "socket.io-client";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell,
} from "recharts";
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";

// Fix Leaflet default icon paths broken by webpack
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const API_BASE = "http://localhost:5000";
const socket = io(API_BASE, { autoConnect: true });
const EVENT_COLORS = ["#e36209", "#0075ca", "#28a745", "#6f42c1", "#d73a49", "#0366d6"];

async function geocode(location) {
  if (!location || location === "Unknown") return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(location)}&format=json&limit=1`;
    const res = await fetch(url, { headers: { "Accept-Language": "en" } });
    const data = await res.json();
    if (data.length > 0) return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch (_) {}
  return null;
}

function StatCard({ label, value }) {
  return (
    <div className="stat-card">
      <span className="stat-value">{value ?? "—"}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function EventChart({ events }) {
  const counts = events.reduce((acc, e) => {
    acc[e.type] = (acc[e.type] || 0) + 1;
    return acc;
  }, {});
  const data = Object.entries(counts).map(([name, value]) => ({ name: name.replace("Event", ""), value }));

  return (
    <div className="card">
      <h3 className="card-title">Event Types</h3>
      <ResponsiveContainer width="100%" height={220}>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, value }) => `${name} (${value})`}>
            {data.map((_, i) => <Cell key={i} fill={EVENT_COLORS[i % EVENT_COLORS.length]} />)}
          </Pie>
          <Tooltip />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

function RepoChart({ repos }) {
  const data = repos.filter((r) => r.stargazers_count > 0).sort((a, b) => b.stargazers_count - a.stargazers_count).slice(0, 8).map((r) => ({ name: r.name, stars: r.stargazers_count }));
  if (!data.length) return <div className="card"><h3 className="card-title">Top Repos by Stars</h3><p className="muted">No starred repos found.</p></div>;
  return (
    <div className="card">
      <h3 className="card-title">Top Repos by Stars</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} margin={{ top: 5, right: 10, left: -10, bottom: 40 }}>
          <XAxis dataKey="name" angle={-35} textAnchor="end" tick={{ fontSize: 11, fontFamily: "IBM Plex Mono" }} />
          <YAxis tick={{ fontSize: 11 }} />
          <Tooltip />
          <Bar dataKey="stars" fill="#0366d6" radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function LanguageChart({ repos }) {
  const counts = repos.reduce((acc, r) => {
    if (r.language) acc[r.language] = (acc[r.language] || 0) + 1;
    return acc;
  }, {});
  const data = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, value]) => ({ name, value }));
  if (!data.length) return null;
  return (
    <div className="card">
      <h3 className="card-title">Languages Used</h3>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20 }}>
          <XAxis type="number" tick={{ fontSize: 11 }} />
          <YAxis dataKey="name" type="category" width={90} tick={{ fontSize: 11, fontFamily: "IBM Plex Mono" }} />
          <Tooltip />
          <Bar dataKey="value" fill="#28a745" radius={[0, 3, 3, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ActivityFeed({ events }) {
  const label = (e) => {
    if (e.type === "PushEvent") return `Pushed to ${e.repo?.name}`;
    if (e.type === "CreateEvent") return `Created ${e.payload?.ref_type} in ${e.repo?.name}`;
    if (e.type === "IssuesEvent") return `${e.payload?.action} issue in ${e.repo?.name}`;
    if (e.type === "PullRequestEvent") return `PR ${e.payload?.action} in ${e.repo?.name}`;
    if (e.type === "WatchEvent") return `Starred ${e.repo?.name}`;
    if (e.type === "ForkEvent") return `Forked ${e.repo?.name}`;
    return `${e.type} on ${e.repo?.name}`;
  };

  return (
    <div className="card feed-card">
      <h3 className="card-title">Recent Activity</h3>
      <ul className="feed">
        {events.slice(0, 15).map((e, i) => (
          <li key={i} className="feed-item">
            <span className="feed-dot" style={{ background: EVENT_COLORS[i % EVENT_COLORS.length] }} />
            <div>
              <p className="feed-text">{label(e)}</p>
              <p className="feed-time">{new Date(e.created_at).toLocaleString()}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function LocationMap({ user, coords }) {
  if (!coords) return <div className="card"><h3 className="card-title">Location</h3><p className="muted">No mappable location found for this user.</p></div>;
  return (
    <div className="card map-card">
      <h3 className="card-title">Location — {user.location}</h3>
      <MapContainer center={[coords.lat, coords.lng]} zoom={6} style={{ height: 280, borderRadius: 6 }}>
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution='© OpenStreetMap' />
        <Marker position={[coords.lat, coords.lng]}><Popup>{user.login} — {user.location}</Popup></Marker>
      </MapContainer>
    </div>
  );
}

function RecentSearches({ searches, onSelect }) {
  if (!searches.length) return null;
  return (
    <div className="recent-searches">
      <h4 className="recent-title">Recent Searches</h4>
      <ul>
        {searches.map((s) => (
          <li key={s._id} className="recent-item" onClick={() => onSelect(s.username)}>
            <span className="recent-user">@{s.username}</span>
            <span className="recent-meta">{s.repoCount} repos</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── NEW FEATURE: Contribution Chart ──────────────────────────────────────────
function ContributionChart({ username }) {
  return (
    <div className="card" style={{ overflowX: "auto" }}>
      <h3 className="card-title">Contributions (Last Year)</h3>
      <img 
        src={`https://ghchart.rshah.org/${username}`} 
        alt={`${username}'s GitHub contribution chart`} 
        style={{ minWidth: "700px", padding: "10px", filter: "hue-rotate(0deg)" }} 
      />
    </div>
  );
}

// ── NEW FEATURE: Skeleton Loader ─────────────────────────────────────────────
function SkeletonLoader() {
  return (
    <div className="skeleton-wrapper">
      <div className="skeleton profile-skeleton"></div>
      <div className="stats-row">
        {[1, 2, 3, 4].map((i) => <div key={i} className="skeleton stat-skeleton"></div>)}
      </div>
      <div className="grid-2">
        <div className="skeleton chart-skeleton"></div>
        <div className="skeleton chart-skeleton"></div>
      </div>
    </div>
  );
}

function Toast({ message, onDone }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [onDone]);
  return <div className="toast">{message}</div>;
}

export default function App() {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [user, setUser] = useState(null);
  const [repos, setRepos] = useState([]);
  const [events, setEvents] = useState([]);
  const [coords, setCoords] = useState(null);
  const [searches, setSearches] = useState([]);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    fetch(`${API_BASE}/api/searches`).then((r) => r.json()).then(setSearches).catch(() => {});
  }, []);

  useEffect(() => {
    socket.on("new_search", ({ username }) => {
      setToast(`Someone just searched @${username}`);
      fetch(`${API_BASE}/api/searches`).then((r) => r.json()).then(setSearches).catch(() => {});
    });
    return () => socket.off("new_search");
  }, []);

  const search = useCallback(async (uname) => {
    const username = (uname || input).trim();
    if (!username) return;
    setLoading(true);
    setError(null);
    
    // We intentionally don't clear the user here immediately so the UI 
    // transitions smoothly into the skeleton loader.

    try {
      const [profileRes, eventsRes] = await Promise.all([
        fetch(`${API_BASE}/api/user/${username}`),
        fetch(`${API_BASE}/api/user/${username}/events`),
      ]);

      if (!profileRes.ok) throw new Error("User not found");

      const { user: u, repos: r } = await profileRes.json();
      const evts = await eventsRes.json();

      setUser(u);
      setRepos(r);
      setEvents(evts);

      socket.emit("watch_user", { username });

      if (u.location) {
        const c = await geocode(u.location);
        setCoords(c);
      } else {
        setCoords(null);
      }
    } catch (err) {
      setError(err.message);
      setUser(null); // Clear user only on error
    } finally {
      setLoading(false);
    }
  }, [input]);

  const handleKey = (e) => { if (e.key === "Enter") search(); };

  return (
    <div className="app">
      {toast && <Toast message={toast} onDone={() => setToast(null)} />}

      <header className="header">
        <div className="header-inner">
          <h1 className="logo">github<span>{" "}</span>visualizer</h1>
          <div className="search-row">
            <input
              className="search-input"
              placeholder="GitHub username..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
            />
            <button className="search-btn" onClick={() => search()} disabled={loading}>
              {loading ? "Searching..." : "Search"}
            </button>
          </div>
          <RecentSearches searches={searches} onSelect={(u) => { setInput(u); search(u); }} />
        </div>
      </header>

      <main className="main">
        {error && <div className="error-msg">⚠ {error}</div>}

        {!user && !loading && !error && (
          <div className="empty-state">
            <p>Enter a GitHub username to visualize their activity.</p>
          </div>
        )}

        {/* Show skeletons while loading */}
        {loading && <SkeletonLoader />}

        {/* Show data when NOT loading and user exists */}
        {user && !loading && (
          <>
            <div className="profile-bar">
              <img src={user.avatar_url} alt="avatar" className="avatar" />
              <div>
                <h2 className="profile-name">{user.name || user.login}</h2>
                <p className="profile-sub">@{user.login} {user.location ? `· ${user.location}` : ""}</p>
                {user.bio && <p className="profile-bio">{user.bio}</p>}
              </div>
            </div>

            <ContributionChart username={user.login} />

            <div className="stats-row">
              <StatCard label="Public Repos" value={user.public_repos} />
              <StatCard label="Followers" value={user.followers} />
              <StatCard label="Following" value={user.following} />
              <StatCard label="Recent Events" value={events.length} />
            </div>

            <div className="grid-2">
              <RepoChart repos={repos} />
              <LanguageChart repos={repos} />
            </div>

            <div className="grid-2">
              {events.length > 0 && <EventChart events={events} />}
              <LocationMap user={user} coords={coords} />
            </div>

            {events.length > 0 && <ActivityFeed events={events} />}
          </>
        )}
      </main>
    </div>
  );
}