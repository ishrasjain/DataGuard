
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  ShieldCheck,
  Palette,
  Database,
  RotateCcw,
  Save,
  CheckCircle2,
  Settings as SettingsIcon,
  Sun,
  Moon,
} from "lucide-react";

const STORAGE_KEY = "dq-platform-settings";

const defaults = {
  emailAlerts: true,
  qualityAlerts: true,
  driftAlerts: true,
  anomalyAlerts: true,
  recommendationAlerts: false,
  theme: "light",
  density: "comfortable",
  defaultPage: "dashboard",
  reportFormat: "pdf",
  includeCharts: true,
  maskSensitiveData: true,
};

function readSettings() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved
      ? { ...defaults, ...JSON.parse(saved) }
      : { ...defaults };
  } catch {
    return { ...defaults };
  }
}

function applyAppearance(settings) {
  const root = document.documentElement;
  root.classList.toggle("dark", settings.theme === "dark");
  root.classList.toggle("compact-ui", settings.density === "compact");
  root.style.colorScheme = settings.theme;
}

function Toggle({ checked, onChange, title, description }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
      <span>
        <span className="block text-sm font-semibold text-slate-800">
          {title}
        </span>
        <span className="mt-1 block text-sm leading-5 text-slate-500">
          {description}
        </span>
      </span>

      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />

      <span className="relative h-6 w-11 shrink-0 rounded-full bg-slate-300 transition peer-checked:bg-blue-600 peer-focus-visible:ring-4 peer-focus-visible:ring-blue-100 after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}

function SectionHeading({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-3">
      <div className="rounded-xl bg-blue-50 p-2.5 text-blue-600">
        <Icon size={21} />
      </div>
      <div>
        <h2 className="font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm leading-5 text-slate-500">
          {description}
        </p>
      </div>
    </div>
  );
}

export default function Settings() {
  const [settings, setSettings] = useState(() => readSettings());
  const [message, setMessage] = useState("");
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    applyAppearance(settings);
  }, [settings.theme, settings.density]);

  const update = (name, value) => {
    setSettings((previous) => ({ ...previous, [name]: value }));
    setMessage("");
  };

  const saveSettings = (e) => {
    e.preventDefault();

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      applyAppearance(settings);
      window.dispatchEvent(
        new CustomEvent("dq-settings-updated", { detail: settings })
      );
      setMessage("Settings saved successfully on this device.");
    } catch {
      setMessage("Unable to save settings. Check your browser storage.");
    }
  };

  const resetSettings = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(defaults));
      setSettings({ ...defaults });
      applyAppearance(defaults);
      window.dispatchEvent(
        new CustomEvent("dq-settings-updated", { detail: defaults })
      );
      setConfirmReset(false);
      setMessage("All settings have been restored to their defaults.");
    } catch {
      setConfirmReset(false);
      setMessage("Unable to reset settings in this browser.");
    }
  };

  const cardClass =
    "settings-card rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7";

  const selectClass =
    "settings-input mt-2 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";

  return (
    <div className="settings-page min-h-screen bg-slate-50 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-5xl">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-blue-600"
        >
          <ArrowLeft size={17} />
          Back to Dashboard
        </Link>

        <div className="mt-6">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-600">
            Preferences and controls
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
            Settings
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Personalize your workspace, manage alerts, and configure
            analysis and report defaults.
          </p>
        </div>

        {message && (
          <div
            role="status"
            className="mt-5 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800"
          >
            <CheckCircle2 size={18} />
            <span>{message}</span>
            <button
              type="button"
              className="ml-auto font-semibold"
              onClick={() => setMessage("")}
              aria-label="Dismiss message"
            >
              ×
            </button>
          </div>
        )}

        <form onSubmit={saveSettings} className="mt-7 space-y-6">
          <section className={cardClass}>
            <SectionHeading
              icon={Bell}
              title="Notification preferences"
              description="Choose which types of alerts you want enabled."
            />

            <div className="mt-5 divide-y divide-slate-100">
              <Toggle
                title="Email notifications"
                description="Enable the preference for important platform email alerts."
                checked={settings.emailAlerts}
                onChange={(v) => update("emailAlerts", v)}
              />
              <Toggle
                title="Data quality alerts"
                description="Alerts for missing, invalid, or duplicate values."
                checked={settings.qualityAlerts}
                onChange={(v) => update("qualityAlerts", v)}
              />
              <Toggle
                title="Data drift alerts"
                description="Alerts for significant changes in feature distributions."
                checked={settings.driftAlerts}
                onChange={(v) => update("driftAlerts", v)}
              />
              <Toggle
                title="Anomaly alerts"
                description="Alerts for records or patterns flagged as unusual."
                checked={settings.anomalyAlerts}
                onChange={(v) => update("anomalyAlerts", v)}
              />
              <Toggle
                title="AI recommendation alerts"
                description="Alerts when new improvement recommendations are available."
                checked={settings.recommendationAlerts}
                onChange={(v) => update("recommendationAlerts", v)}
              />
            </div>
          </section>

          <section className={cardClass}>
            <SectionHeading
              icon={Palette}
              title="Appearance"
              description="Change the theme and spacing of your workspace."
            />

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="theme" className="text-sm font-semibold text-slate-700">
                  Color theme
                </label>
                <select
                  id="theme"
                  value={settings.theme}
                  onChange={(e) => update("theme", e.target.value)}
                  className={selectClass}
                >
                  <option value="light">Light theme</option>
                  <option value="dark">Dark theme</option>
                </select>

                <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                  {settings.theme === "dark" ? (
                    <Moon size={16} />
                  ) : (
                    <Sun size={16} />
                  )}
                  {settings.theme === "dark"
                    ? "Dark theme preview is active."
                    : "Light theme preview is active."}
                </div>
              </div>

              <div>
                <label htmlFor="density" className="text-sm font-semibold text-slate-700">
                  Interface density
                </label>
                <select
                  id="density"
                  value={settings.density}
                  onChange={(e) => update("density", e.target.value)}
                  className={selectClass}
                >
                  <option value="comfortable">Comfortable spacing</option>
                  <option value="compact">Compact spacing</option>
                </select>
                <p className="mt-2 text-xs text-slate-500">
                  Compact mode reduces spacing on supported components.
                </p>
              </div>
            </div>
          </section>

          <section className={cardClass}>
            <SectionHeading
              icon={Database}
              title="Data analysis defaults"
              description="Choose your preferred starting page and report settings."
            />

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="defaultPage" className="text-sm font-semibold text-slate-700">
                  Default landing page
                </label>
                <select
                  id="defaultPage"
                  value={settings.defaultPage}
                  onChange={(e) => update("defaultPage", e.target.value)}
                  className={selectClass}
                >
                  <option value="dashboard">Dashboard</option>
                  <option value="datasets">Datasets</option>
                </select>
              </div>

              <div>
                <label htmlFor="reportFormat" className="text-sm font-semibold text-slate-700">
                  Preferred report format
                </label>
                <select
                  id="reportFormat"
                  value={settings.reportFormat}
                  onChange={(e) => update("reportFormat", e.target.value)}
                  className={selectClass}
                >
                  <option value="pdf">PDF</option>
                  <option value="csv">CSV</option>
                  <option value="json">JSON</option>
                </select>
              </div>
            </div>

            <div className="mt-5 divide-y divide-slate-100">
              <Toggle
                title="Include charts in reports"
                description="Set whether charts should be included when report export supports them."
                checked={settings.includeCharts}
                onChange={(v) => update("includeCharts", v)}
              />
            </div>
          </section>

          <section className={cardClass}>
            <SectionHeading
              icon={ShieldCheck}
              title="Privacy and security"
              description="Choose your preference for displaying sensitive fields."
            />

            <div className="mt-5">
              <Toggle
                title="Mask sensitive data"
                description="Save a preference to hide sensitive fields in compatible dataset views. This setting alone does not anonymize data."
                checked={settings.maskSensitiveData}
                onChange={(v) => update("maskSensitiveData", v)}
              />
            </div>

            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-900">
              <strong>Healthcare data reminder:</strong> Do not upload real
              patient records into this demo without appropriate access
              controls, authorization, and data-protection safeguards.
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw size={16} />
              Reset defaults
            </button>

            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
            >
              <Save size={17} />
              Save settings
            </button>
          </div>
        </form>

        {confirmReset && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="reset-title"
              className="settings-dialog w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-amber-50 p-3 text-amber-700">
                  <SettingsIcon size={22} />
                </div>
                <h2 id="reset-title" className="text-lg font-bold text-slate-900">
                  Reset settings?
                </h2>
              </div>

              <p className="mt-4 text-sm leading-6 text-slate-600">
                This restores the default theme and preferences on this device.
              </p>

              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={resetSettings}
                  className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700"
                >
                  Reset settings
                </button>
              </div>
            </div>
          </div>
        )}

        <p className="mt-7 text-center text-xs text-slate-400">
          Preferences are stored in this browser and are not synced across devices.
        </p>
      </div>
    </div>
  );
}
