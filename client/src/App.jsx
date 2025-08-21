import React, { useState } from "react";
import Composer from "./components/Composer.jsx";
import Home from "./pages/home.jsx";

export default function App() {
  const [refresh, setRefresh] = useState(0);

  return (
    <div className="max-w-6xl mx-auto p-4 space-y-8">
      {/* Header */}
      <header className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">IIIT-Una Feed</h1>
        <span className="text-sm text-gray-500">No-login • Cookie-based identity</span>
      </header>

      {/* Composer */}
      <div className="max-w-3xl">
        <Composer onPosted={() => setRefresh((x) => x + 1)} />
      </div>

      {/* Home sections (Events, Lost & Found, Announcements) */}
      <Home refresh={refresh} />
    </div>
  );
}
