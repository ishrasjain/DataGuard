
import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App.jsx";

// Load saved DataGuard preferences before rendering the app.
const SETTINGS_KEY = "dq-platform-settings";

try {
  const savedSettings = JSON.parse(
    localStorage.getItem(SETTINGS_KEY) || "{}"
  );

  const isDark = savedSettings.theme === "dark";
  const isCompact = savedSettings.density === "compact";

  document.documentElement.classList.toggle("dark", isDark);
  document.documentElement.classList.toggle(
    "compact-ui",
    isCompact
  );

  document.documentElement.style.colorScheme = isDark
    ? "dark"
    : "light";
} catch (error) {
  console.error("Could not load saved appearance settings:", error);

  document.documentElement.classList.remove("dark", "compact-ui");
  document.documentElement.style.colorScheme = "light";
}

// Render the React application.
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
