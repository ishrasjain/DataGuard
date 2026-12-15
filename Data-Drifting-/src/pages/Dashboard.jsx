
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  LayoutDashboard,
  Database,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Lightbulb,
  Settings,
  LogOut,
  Search,
  Bell,
  ChevronDown,
  ArrowUpRight,
  ArrowDownRight,
  CheckCircle2,
  AlertCircle,
  X,
  UserRound,
  Upload,
  ExternalLink,
  Check,
  Menu,
} from "lucide-react";


// Dashboard data is read from the same localStorage entries created by Datasets.jsx.
// No demo datasets, sample metrics, or invented chart history are used.
function readSavedDatasets() {
  const byId = new Map();
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("dataset_")) continue;
      try {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (!saved || typeof saved !== "object") continue;
        const result = saved.result || saved.analysis || saved.backend_result || saved;
        const name = saved.dataset_name || saved.name || saved.filename || saved.fileName;
        const rows = Number(
          result.dataset?.rows ?? result.dataset?.row_count ?? saved.records ??
          saved.row_count ?? saved.total_records ?? 0
        );
        const hasAnalysis = Boolean(
          result.data_quality || result.drift || result.anomaly_detection ||
          result.recommendations || result.health_score || saved.data_quality ||
          saved.drift || saved.anomaly_detection || saved.recommendations
        );
        const hasBaseline = Boolean(result.baseline?.created || saved.baseline?.created);
        if (!name || (rows <= 0 && !hasAnalysis && !hasBaseline)) continue;

        const id = String(saved.dataset_id || saved.id || key.slice("dataset_".length));
        const timestamp = saved.analyzed_at || saved.uploaded_at || saved.updatedAt || saved.created_at || null;
        const previous = byId.get(id);
        const currentTime = timestamp ? new Date(timestamp).getTime() : 0;
        const previousTime = previous?.timestamp ? new Date(previous.timestamp).getTime() : 0;
        if (!previous || currentTime >= previousTime || !Number.isFinite(previousTime)) {
          byId.set(id, { ...saved, timestamp });
        }
      } catch {
        // Ignore malformed dataset entries.
      }
    }
  } catch {
    return [];
  }
  return Array.from(byId.values());
}

function getAnalysis(saved) {
  return saved?.result || saved?.analysis || saved?.backend_result || saved || {};
}

function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace("%", "").replace(/,/g, "").trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function firstNumber(...values) {
  for (const value of values) {
    const parsed = toNumber(value);
    if (parsed !== null) return parsed;
  }
  return null;
}

function getQuality(saved) {
  const result = getAnalysis(saved);
  const quality = result.data_quality || saved.data_quality || {};
  return firstNumber(
    quality.overall_quality_score,
    quality.quality_score,
    quality.overall_score,
    result.health_score?.health_score
  );
}

function getDrift(saved) {
  const drift = getAnalysis(saved).drift || saved.drift || {};
  return firstNumber(
    drift.drift_score,
    drift.overall_drift_score,
    drift.drift_percentage,
    drift.score,
    typeof drift.overall_drift === "number" || typeof drift.overall_drift === "string"
      ? drift.overall_drift
      : null
  );
}

function countItems(value) {
  if (Array.isArray(value)) return value.length;
  if (value && typeof value === "object") {
    for (const key of ["items", "results", "anomalies", "detections", "recommendations", "alerts"]) {
      if (Array.isArray(value[key])) return value[key].length;
    }
    const numeric = firstNumber(value.count, value.total, value.total_count, value.number);
    if (numeric !== null) return numeric;
  }
  return null;
}

function getAnomalyCount(saved) {
  const result = getAnalysis(saved);
  const anomaly = result.anomaly_detection || saved.anomaly_detection;
  if (!anomaly) return null;

  const direct = countItems(anomaly);
  if (direct !== null) return direct;

  if (typeof anomaly === "object") {
    const counts = Object.values(anomaly)
      .map((entry) => countItems(entry))
      .filter((value) => value !== null);
    if (counts.length) return Math.max(...counts);
  }
  return null;
}

function getRecommendations(saved) {
  const value = getAnalysis(saved).recommendations ?? saved.recommendations;
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.recommendations)) return value.recommendations;
  return [];
}

function getDatasetRow(saved, index) {
  const result = getAnalysis(saved);
  const quality = getQuality(saved);
  const driftScore = getDrift(saved);
  const rows = firstNumber(result.dataset?.rows, saved.dataset?.rows, saved.records, saved.row_count);
  const driftLevel = result.drift?.drift_level || result.drift?.severity ||
    (driftScore === null ? "Pending" : driftScore >= 20 ? "High" : driftScore >= 5 ? "Medium" : "Low");
  const status = quality === null ? "Pending" :
    quality >= 90 && (driftLevel === "Low" || driftLevel === "Pending") ? "Healthy" :
    quality >= 70 ? "Warning" : "Critical";

  return {
    id: String(saved.dataset_id || saved.id || saved.dataset?.dataset_id || index + 1),
    name: saved.dataset_name || saved.name || saved.filename || `Dataset ${index + 1}`,
    records: rows === null ? "0" : rows.toLocaleString(),
    quality,
    drift: driftLevel,
    status,
    updatedAt: saved.analyzed_at || saved.uploaded_at || saved.updatedAt || saved.created_at || null,
    saved,
  };
}

function formatRelativeTime(value) {
  if (!value) return "Time unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hour${Math.floor(seconds / 3600) === 1 ? "" : "s"} ago`;
  if (seconds < 172800) return "Yesterday";
  return `${Math.floor(seconds / 86400)} days ago`;
}

function buildDashboardNotifications(datasets) {
  const alerts = [];
  datasets.forEach((dataset) => {
    const analysis = getAnalysis(dataset.saved);
    const timestamp = dataset.updatedAt;
    const routeBase = `/datasets/${dataset.id}`;

    if (dataset.drift !== "Pending" && dataset.drift !== "Low") {
      alerts.push({
        id: `${dataset.id}-drift`,
        type: dataset.drift === "High" ? "error" : "warning",
        title: "Data drift detected",
        message: `${dataset.name}: ${dataset.drift} drift`,
        time: formatRelativeTime(timestamp),
        read: false,
        route: `${routeBase}/drift`,
      });
    }

    const anomalyCount = getAnomalyCount(dataset.saved);
    if (anomalyCount > 0) {
      alerts.push({
        id: `${dataset.id}-anomalies`,
        type: "warning",
        title: "Anomalies detected",
        message: `${anomalyCount} anomal${anomalyCount === 1 ? "y" : "ies"} found in ${dataset.name}.`,
        time: formatRelativeTime(timestamp),
        read: false,
        route: `${routeBase}/anomalies`,
      });
    }

    const recommendations = getRecommendations(dataset.saved);
    if (recommendations.length) {
      alerts.push({
        id: `${dataset.id}-recommendations`,
        type: "success",
        title: "Recommendations available",
        message: `${recommendations.length} recommendation${recommendations.length === 1 ? "" : "s"} for ${dataset.name}.`,
        time: formatRelativeTime(timestamp),
        read: false,
        route: `${routeBase}/recommendations`,
      });
    }
  });

  return alerts.slice(0, 8);
}

function readProfile() {
  try {
    return JSON.parse(
      localStorage.getItem("dq-platform-profile") || "{}"
    );
  } catch {
    return {};
  }
}

function StatusBadge({ status }) {
  const styles = {
    Healthy: "bg-emerald-500/10 text-emerald-400",
    Warning: "bg-amber-500/10 text-amber-400",
    Critical: "bg-red-500/10 text-red-400",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs ${
        styles[status] || "bg-slate-700 text-slate-300"
      }`}
    >
      {status}
    </span>
  );
}

export default function Dashboard() {
  const navigate = useNavigate();

  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const [showLogout, setShowLogout] = useState(false);

  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState("7");
  const [savedDatasets, setSavedDatasets] = useState(readSavedDatasets);
  const [notifications, setNotifications] = useState([]);
  const [clockNow, setClockNow] = useState(Date.now());
  const [profile, setProfile] = useState(readProfile);
  const [message, setMessage] = useState("");

  useEffect(() => {
    const syncProfile = () => setProfile(readProfile());

    window.addEventListener("storage", syncProfile);
    window.addEventListener("focus", syncProfile);

    return () => {
      window.removeEventListener("storage", syncProfile);
      window.removeEventListener("focus", syncProfile);
    };
  }, []);

  useEffect(() => {
    const refreshDatasets = () => setSavedDatasets(readSavedDatasets());
    refreshDatasets();
    window.addEventListener("storage", refreshDatasets);
    window.addEventListener("focus", refreshDatasets);
    const interval = window.setInterval(() => {
      setClockNow(Date.now());
      refreshDatasets();
    }, 30000);
    return () => {
      window.removeEventListener("storage", refreshDatasets);
      window.removeEventListener("focus", refreshDatasets);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (showMobileMenu || showLogout) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }

    return () => {
      document.body.style.overflow = "";
    };
  }, [showMobileMenu, showLogout]);

  const datasets = useMemo(
    () => savedDatasets
      .map((saved, index) => getDatasetRow(saved, index))
      .filter((dataset) => dataset.name.toLowerCase().includes(query.trim().toLowerCase())),
    [savedDatasets, query]
  );

  const dashboardMetrics = useMemo(() => {
    const qualityValues = datasets.map((item) => item.quality).filter((value) => value !== null);
    const driftValues = datasets.map((item) => getDrift(item.saved)).filter((value) => value !== null);
    const anomalyValues = datasets.map((item) => getAnomalyCount(item.saved)).filter((value) => value !== null);
    const recommendationCount = datasets.reduce((total, item) => total + getRecommendations(item.saved).length, 0);
    return {
      quality: qualityValues.length ? qualityValues.reduce((a, b) => a + b, 0) / qualityValues.length : null,
      drift: driftValues.length ? driftValues.reduce((a, b) => a + b, 0) / driftValues.length : null,
      anomalies: anomalyValues.length ? anomalyValues.reduce((a, b) => a + b, 0) : null,
      recommendations: recommendationCount,
    };
  }, [datasets]);

  useEffect(() => {
    setNotifications(buildDashboardNotifications(savedDatasets.map((saved, index) => getDatasetRow(saved, index))));
  }, [savedDatasets, clockNow]);

  const unreadCount = notifications.filter((item) => !item.read).length;

  const displayName = profile.name?.trim() || "Ishra Jain";
  const displayRole = profile.role?.trim() || "Data Engineer";

  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const go = (path) => {
    setShowNotifications(false);
    setShowProfileMenu(false);
    setShowMobileMenu(false);
    navigate(path);
  };

  const markAllRead = () => {
    setNotifications((previous) =>
      previous.map((item) => ({ ...item, read: true }))
    );

    setMessage("All notifications marked as read.");
  };

  const openNotification = (item) => {
    setNotifications((previous) =>
      previous.map((notification) =>
        notification.id === item.id
          ? { ...notification, read: true }
          : notification
      )
    );

    go(item.route);
  };

  const logout = () => {
    localStorage.removeItem("dq-platform-session");
    setShowLogout(false);
    go("/login");
  };

  const chartDatasets = datasets.filter((item) => item.quality !== null);
  const bars = chartDatasets.map((item) => ({
    id: item.id,
    name: item.name,
    quality: Math.max(0, Math.min(100, item.quality)),
  }));

  const iconFor = (type) => {
    if (type === "error") return <AlertCircle size={18} />;
    if (type === "warning") return <AlertTriangle size={18} />;
    return <CheckCircle2 size={18} />;
  };

  const notificationStyle = (type) => {
    if (type === "error") return "bg-red-500/10 text-red-400";
    if (type === "warning") return "bg-amber-500/10 text-amber-400";
    return "bg-emerald-500/10 text-emerald-400";
  };

  const navigationItems = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    path: "/dashboard",
  },
  {
    label: "Datasets",
    icon: Database,
    path: "/datasets",
  },
  {
    label: "Data Quality",
    icon: ShieldCheck,
    path: "/datasets",
  },
  {
    label: "Data Drift",
    icon: TrendingUp,
    path: "/datasets",
  },
  {
    label: "Anomalies",
    icon: AlertTriangle,
    path: "/datasets",
  },
  {
    label: "Recommendations",
    icon: Lightbulb,
    path: "/datasets",
  },
];

  const NavigationLinks = ({ mobile = false }) => (
    <>
      {navigationItems.map(({ label, icon: Icon, path }) => (
        <button
          key={label}
          onClick={() => go(path)}
          className={`flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left transition ${
            label === "Dashboard"
              ? "bg-blue-600/10 text-blue-400"
              : "text-slate-400 hover:bg-slate-800 hover:text-white"
          }`}
        >
          <Icon size={18} />
          <span>{label}</span>
        </button>
      ))}

      <div className="my-5 border-t border-slate-800" />

      <button
        onClick={() => go("/profile")}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-slate-400 hover:bg-slate-800 hover:text-white"
      >
        <UserRound size={18} />
        My Profile
      </button>

      <button
        onClick={() => go("/settings")}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-slate-400 hover:bg-slate-800 hover:text-white"
      >
        <Settings size={18} />
        Settings
      </button>

      <button
        onClick={() => {
          setShowMobileMenu(false);
          setShowLogout(true);
        }}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-slate-400 hover:bg-red-500/10 hover:text-red-400"
      >
        <LogOut size={18} />
        Logout
      </button>
    </>
  );

  return (
    <div className="dashboard-page relative flex min-h-screen w-full overflow-x-hidden bg-slate-950 text-white">

      {/* DESKTOP SIDEBAR */}
      <aside className="relative z-20 hidden w-64 shrink-0 flex-col border-r border-slate-800 bg-slate-900 md:flex">
        <div className="flex h-20 items-center gap-3 border-b border-slate-800 px-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600">
            <Database size={21} />
          </div>

          <div>
            <h1 className="font-semibold">DataGuard</h1>
            <p className="text-xs text-slate-500">Data Intelligence</p>
          </div>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto px-4 py-6">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Navigation
          </p>

          <NavigationLinks />
        </nav>
      </aside>

      {/* MOBILE DRAWER OVERLAY */}
      {showMobileMenu && (
        <div
          className="fixed inset-0 z-[80] bg-black/60 md:hidden"
          onClick={() => setShowMobileMenu(false)}
        />
      )}

      {/* MOBILE SLIDE-OUT DRAWER */}
      <aside
        className={`fixed inset-y-0 left-0 z-[90] flex w-[min(280px,85vw)] flex-col border-r border-slate-800 bg-slate-900 shadow-2xl transition-transform duration-300 md:hidden ${
          showMobileMenu ? "translate-x-0" : "-translate-x-full"
        }`}
        aria-hidden={!showMobileMenu}
      >
        <div className="flex h-20 items-center justify-between border-b border-slate-800 px-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600">
              <Database size={21} />
            </div>

            <div>
              <h1 className="font-semibold">DataGuard</h1>
              <p className="text-xs text-slate-500">Data Intelligence</p>
            </div>
          </div>

          <button
            onClick={() => setShowMobileMenu(false)}
            aria-label="Close navigation"
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X size={21} />
          </button>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto px-4 py-6">
          <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-wider text-slate-600">
            Navigation
          </p>

          <NavigationLinks mobile />
        </nav>

        <div className="border-t border-slate-800 p-4">
          <p className="truncate text-sm font-medium">{displayName}</p>
          <p className="mt-1 truncate text-xs text-slate-500">
            {displayRole}
          </p>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <main className="min-w-0 flex-1">

        {/* TOP BAR */}
        <header className="sticky top-0 z-40 flex min-h-20 flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-3 py-3 backdrop-blur sm:px-6 lg:px-8">

          <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-4">

            {/* MOBILE MENU BUTTON */}
            <button
              onClick={() => {
                setShowMobileMenu(true);
                setShowNotifications(false);
                setShowProfileMenu(false);
              }}
              aria-label="Open navigation menu"
              aria-expanded={showMobileMenu}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white md:hidden"
            >
              <Menu size={23} />
            </button>

            {/* SEARCH */}
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQuery("");
                  if (e.key === "Enter") go("/datasets");
                }}
                placeholder="Search datasets..."
                aria-label="Search datasets"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500 sm:pl-10"
              />

              {query && (
                <div className="absolute left-0 right-0 top-12 z-50 max-h-64 overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-2 shadow-xl">
                  {datasets.length ? (
                    datasets.map((dataset) => (
                      <button
                        key={dataset.id}
                        onClick={() => go(`/datasets/${dataset.id}`)}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-sm hover:bg-slate-800"
                      >
                        {dataset.name}
                        <ExternalLink size={14} className="text-slate-500" />
                      </button>
                    ))
                  ) : (
                    <p className="p-3 text-sm text-slate-400">
                      No matching datasets.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* TOP BAR ACTIONS */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">

            {/* NOTIFICATIONS */}
            <div className="relative">
              <button
                aria-label="Open notifications"
                aria-expanded={showNotifications}
                onClick={() => {
                  setShowNotifications((value) => !value);
                  setShowProfileMenu(false);
                }}
                className="relative flex h-10 w-10 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <Bell size={21} />

                {unreadCount > 0 && (
                  <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowNotifications(false)}
                  />

                  <div className="fixed right-2 top-20 z-50 w-[min(360px,calc(100vw-1rem))] overflow-hidden rounded-xl border border-slate-700 bg-slate-900 shadow-2xl sm:absolute sm:right-0 sm:top-12 sm:w-[360px]">
                    <div className="flex items-center justify-between border-b border-slate-800 p-4">
                      <div>
                        <h3 className="font-semibold">Notifications</h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {unreadCount} unread
                        </p>
                      </div>

                      <button
                        aria-label="Close notifications"
                        onClick={() => setShowNotifications(false)}
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    <div className="max-h-[60vh] overflow-y-auto">
                      {notifications.map((item) => (
                        <button
                          key={item.id}
                          onClick={() => openNotification(item)}
                          className={`flex w-full gap-3 border-b border-slate-800 p-4 text-left hover:bg-slate-800 ${
                            !item.read ? "bg-blue-500/5" : ""
                          }`}
                        >
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${notificationStyle(item.type)}`}
                          >
                            {iconFor(item.type)}
                          </span>

                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2 text-sm font-medium">
                              {item.title}
                              {!item.read && (
                                <span className="h-2 w-2 shrink-0 rounded-full bg-blue-400" />
                              )}
                            </span>

                            <span className="mt-1 block break-words text-xs leading-5 text-slate-400">
                              {item.message}
                            </span>

                            <span className="mt-2 block text-[11px] text-slate-500">
                              {item.time}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap justify-between gap-3 p-3">
                      <button
                        onClick={() => setShowNotifications(false)}
                        className="text-xs text-slate-400 hover:text-white"
                      >
                        Close
                      </button>

                      <button
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                      >
                        <Check size={14} />
                        Mark all as read
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* PROFILE MENU */}
            <div className="relative">
              <button
                aria-label="Open profile menu"
                aria-expanded={showProfileMenu}
                onClick={() => {
                  setProfile(readProfile());
                  setShowProfileMenu((value) => !value);
                  setShowNotifications(false);
                }}
                className="flex items-center gap-2 border-l border-slate-800 pl-2 text-left hover:opacity-80 sm:gap-3 sm:pl-4"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-sm font-semibold">
                  {initials || "U"}
                </span>

                <span className="hidden lg:block">
                  <span className="block max-w-36 truncate text-sm font-medium">
                    {displayName}
                  </span>
                  <span className="block max-w-36 truncate text-xs text-slate-500">
                    {displayRole}
                  </span>
                </span>

                <ChevronDown size={16} className="text-slate-500" />
              </button>

              {showProfileMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowProfileMenu(false)}
                  />

                  <div className="absolute right-0 top-12 z-50 w-52 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 py-1 shadow-2xl">
                    <button
                      onClick={() => go("/profile")}
                      className="w-full px-4 py-3 text-left text-sm text-slate-300 hover:bg-slate-800"
                    >
                      My Profile
                    </button>

                    <button
                      onClick={() => go("/settings")}
                      className="w-full px-4 py-3 text-left text-sm text-slate-300 hover:bg-slate-800"
                    >
                      Settings
                    </button>

                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        setShowLogout(true);
                      }}
                      className="w-full px-4 py-3 text-left text-sm text-red-400 hover:bg-slate-800"
                    >
                      Logout
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* DASHBOARD CONTENT */}
        <div className="w-full min-w-0 p-4 sm:p-6 lg:p-8">

          {/* PAGE HEADING */}
          <div className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="mb-1 text-sm text-blue-400">
                DATA INTELLIGENCE
              </p>

              <h1 className="text-2xl font-bold sm:text-3xl">
                Dashboard
              </h1>

              <p className="mt-2 text-sm text-slate-500">
                Monitor the health and reliability of your data.
              </p>
            </div>

            <button
              onClick={() => go("/datasets")}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-3 text-sm font-medium transition hover:bg-blue-500 sm:w-auto"
            >
              <Upload size={17} />
              Add Dataset
            </button>
          </div>

          {message && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-blue-500/20 bg-blue-500/10 p-3 text-sm text-blue-300">
              <span>{message}</span>

              <button
                onClick={() => setMessage("")}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* METRICS */}
          <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

            {[
              {
                label: "Data Quality Score",
                value: dashboardMetrics.quality === null ? "0%" : `${dashboardMetrics.quality.toFixed(1)}%`,
                detail: `${datasets.length} saved dataset${datasets.length === 1 ? "" : "s"}`,
                change: null,
                icon: ShieldCheck,
                color: "text-emerald-400",
                path: "/datasets/1/quality",
                up: true,
              },
              {
                label: "Drift Score",
                value: dashboardMetrics.drift === null ? "0%" : `${dashboardMetrics.drift.toFixed(1)}%`,
                detail: "Average reported drift score",
                change: null,
                icon: TrendingUp,
                color: "text-blue-400",
                path: "/datasets/1/drift",
                up: false,
              },
              {
                label: "Active Anomalies",
                value: dashboardMetrics.anomalies === null ? "0" : String(dashboardMetrics.anomalies),
                detail: "Reported anomalies",
                icon: AlertTriangle,
                color: "text-red-400",
                path: "/datasets/1/anomalies",
              },
              {
                label: "Recommendations",
                value: String(dashboardMetrics.recommendations),
                detail: "Available recommendations",
                icon: Lightbulb,
                color: "text-amber-400",
                path: "/datasets/1/recommendations",
              },
            ].map((item) => {
              const Icon = item.icon;

              return (
                <button
                  key={item.label}
                  onClick={() => go(item.path)}
                  className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5 text-left transition hover:border-blue-500/50 hover:bg-slate-900/80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800 ${item.color}`}
                    >
                      <Icon size={20} />
                    </span>

                    {item.change && (
                      <span className={`flex items-center gap-1 text-xs ${item.color}`}>
                        {item.up ? (
                          <ArrowUpRight size={14} />
                        ) : (
                          <ArrowDownRight size={14} />
                        )}
                        {item.change}
                      </span>
                    )}
                  </div>

                  <p className="mt-5 break-words text-sm text-slate-400">
                    {item.label}
                  </p>

                  <h2 className="mt-1 text-2xl font-bold sm:text-3xl">
                    {item.value}
                  </h2>

                  <p className="mt-2 text-xs text-slate-500">
                    {item.detail}
                  </p>
                </button>
              );
            })}
          </div>

          {/* CHART AND ALERTS */}
          <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-3">

            {/* CHART */}
            <section className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-6 xl:col-span-2">
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">
                    Data Quality Overview
                  </h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Latest quality score by dataset
                  </p>
                </div>

                <span className="text-xs text-slate-500">Current saved analyses</span>
              </div>

              <div className="flex h-52 min-w-0 items-end gap-2 overflow-hidden border-b border-slate-800 px-1 sm:h-64 sm:gap-3 sm:px-3">
                {bars.map((bar) => (
                  <div
                    key={bar.id}
                    className="group relative flex h-full min-w-0 flex-1 items-end"
                    title={`${bar.name}: ${bar.quality.toFixed(1)}%`}
                  >
                    <div className="absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 rounded bg-slate-800 px-2 py-1 text-xs group-hover:block">
                      {bar.quality.toFixed(1)}%
                    </div>
                    <div
                      className="w-full rounded-t-md bg-blue-500/70 transition hover:bg-blue-400"
                      style={{ height: `${bar.quality}%` }}
                    />
                  </div>
                ))}
                {bars.length === 0 && (
                  <p className="m-auto text-sm text-slate-500">Upload and analyze a dataset to see quality results.</p>
                )}
              </div>

              <div className="mt-3 flex justify-between text-xs text-slate-500">
                <span>Start</span>
                <span>{bars.length} dataset{bars.length === 1 ? "" : "s"}</span>
                <span>Latest</span>
              </div>
            </section>

            {/* RECENT ALERTS */}
            <section className="min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-5 sm:p-6">
              <div className="mb-6 flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold">Recent Alerts</h2>

                  <p className="mt-1 text-xs text-slate-500">
                    Based on saved analysis results
                  </p>
                </div>

                <button
                  onClick={() => {
                    setShowProfileMenu(false);
                    setShowNotifications(true);
                  }}
                  className="shrink-0 text-xs text-blue-400 hover:text-blue-300"
                >
                  View all
                </button>
              </div>

              <div className="space-y-5">
                {notifications.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => openNotification(item)}
                    className="flex w-full min-w-0 gap-3 text-left"
                  >
                    <span
                      className={`mt-0.5 shrink-0 ${notificationStyle(item.type).split(" ").slice(1).join(" ")}`}
                    >
                      {iconFor(item.type)}
                    </span>

                    <span className="min-w-0">
                      <span className="block break-words text-sm font-medium">
                        {item.title}
                      </span>

                      <span className="mt-1 block text-xs text-slate-500">
                        {item.time}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>

          {/* DATASET HEALTH */}
          <section className="mt-5 min-w-0 rounded-xl border border-slate-800 bg-slate-900 p-4 sm:p-6">
            <div className="mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-semibold">Dataset Health</h2>

                <p className="mt-1 text-xs text-slate-500">
                  Live results from saved dataset analyses
                </p>
              </div>

              <button
                onClick={() => go("/datasets")}
                className="text-sm text-blue-400 hover:text-blue-300"
              >
                View datasets →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-500">
                    <th className="pb-3 font-medium">Dataset</th>
                    <th className="pb-3 font-medium">Records</th>
                    <th className="pb-3 font-medium">Quality</th>
                    <th className="pb-3 font-medium">Drift</th>
                    <th className="pb-3 font-medium">Status</th>
                    <th className="pb-3 font-medium">Action</th>
                  </tr>
                </thead>

                <tbody>
                  {datasets.map((dataset) => (
                    <tr
                      key={dataset.id}
                      onClick={() => go(`/datasets/${dataset.id}`)}
                      className="cursor-pointer border-b border-slate-800/60 transition hover:bg-slate-800/40"
                    >
                      <td className="py-4 pr-3 font-medium">
                        {dataset.name}
                      </td>

                      <td className="py-4 pr-3 text-slate-400">
                        {dataset.records}
                      </td>

                      <td
                        className={`py-4 pr-3 ${
                          dataset.quality >= 90
                            ? "text-emerald-400"
                            : "text-red-400"
                        }`}
                      >
                        {dataset.quality === null ? "0%" : `${dataset.quality.toFixed(1)}%`}
                      </td>

                      <td
                        className={`py-4 pr-3 ${
                          dataset.drift === "High"
                            ? "text-red-400"
                            : dataset.drift === "Medium"
                              ? "text-amber-400"
                              : "text-blue-400"
                        }`}
                      >
                        {dataset.drift}
                      </td>

                      <td className="py-4 pr-3">
                        <StatusBadge status={dataset.status} />
                      </td>

                      <td className="py-4">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            go(`/datasets/${dataset.id}`);
                          }}
                          className="inline-flex items-center gap-1 text-xs text-blue-400 hover:text-blue-300"
                        >
                          Open <ExternalLink size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {datasets.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-8 text-center text-slate-500"
                      >
                        No datasets match "{query}".

                        <button
                          onClick={() => setQuery("")}
                          className="ml-2 text-blue-400 underline"
                        >
                          Clear search
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>

      {/* LOGOUT CONFIRMATION */}
      {showLogout && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-title"
            className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
          >
            <div className="flex items-center gap-3">
              <span className="rounded-xl bg-red-500/10 p-3 text-red-400">
                <LogOut size={22} />
              </span>

              <h2 id="logout-title" className="text-lg font-semibold">
                Log out?
              </h2>
            </div>

            <p className="mt-4 text-sm leading-6 text-slate-400">
              Are you sure you want to leave your dashboard?
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setShowLogout(false)}
                className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                onClick={logout}
                className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold hover:bg-red-500"
              >
                Log out
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
