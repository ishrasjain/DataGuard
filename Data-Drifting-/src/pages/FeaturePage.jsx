import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Activity,
  AlertTriangle,
  Lightbulb,
  Database,
  TrendingUp,
  FileText,
} from "lucide-react";

const asObject = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

const firstValue = (...values) =>
  values.find((value) => value !== undefined && value !== null && value !== "");

const titleCase = (value) =>
  String(value)
    .replace(/_/g, " ")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatValue = (value) => {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return Number.isInteger(value) ? value.toLocaleString() : value.toFixed(2);
  if (Array.isArray(value)) return `${value.length} item(s)`;
  if (typeof value === "object") return "See details";
  return String(value);
};

const formatDriftNumber = (value) => {
  if (value === null || value === undefined || value === "") return "—";

  const number = Number(value);

  if (!Number.isFinite(number)) return String(value);

  if (number !== 0 && Math.abs(number) < 0.0001) {
    return number.toExponential(3);
  }

  return number.toFixed(4);
};
const flattenData = (value, prefix = "") => {
  if (value === null || value === undefined) return [];
  if (Array.isArray(value)) {
    return value.map((item, index) => ({
      label: `${prefix || "Item"} ${index + 1}`,
      value: item,
    }));
  }
  if (typeof value !== "object") {
    return prefix ? [{ label: prefix, value }] : [];
  }
  return Object.entries(value).flatMap(([key, item]) => {
    const label = prefix ? `${prefix} / ${titleCase(key)}` : titleCase(key);
    if (item && typeof item === "object" && !Array.isArray(item)) {
      return flattenData(item, label);
    }
    if (Array.isArray(item)) {
      return [{ label, value: item }];
    }
    return [{ label, value: item }];
  });
};

function FeaturePage({ type = "feature" }) {
  const { id } = useParams();

  const savedResult = useMemo(() => {
    try {
      const direct = window.localStorage.getItem(`dataset_${id}`);
      if (direct) return asObject(JSON.parse(direct));

      // Fallback for routes that use a display index instead of the saved key.
      for (let index = 0; index < window.localStorage.length; index += 1) {
        const key = window.localStorage.key(index);
        if (!key?.startsWith("dataset_")) continue;
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const candidate = asObject(JSON.parse(raw));
        const dataset = asObject(candidate.dataset);
        if (String(firstValue(candidate.dataset_id, candidate.id, dataset.id, "")) === String(id)) {
          return candidate;
        }
      }
    } catch (error) {
      console.error("Could not load saved feature results:", error);
    }
    return {};
  }, [id]);

  const dataset = asObject(savedResult.dataset);
  const datasetName = firstValue(
    savedResult.dataset_name,
    savedResult.filename,
    dataset.name,
    `Dataset ${id}`
  );

  const config = {
    drift: {
      title: "Data Drift",
      description: "Monitor changes in your dataset compared with its baseline.",
      icon: TrendingUp,
      color: "blue",
      data: asObject(savedResult.drift),
      empty: "No drift results are saved for this dataset yet. Upload a current dataset after creating its baseline to run drift analysis.",
    },
    anomalies: {
      title: "Anomaly Detection",
      description: "Review unusual records detected by the backend models.",
      icon: AlertTriangle,
      color: "amber",
      data: asObject(savedResult.anomaly_detection),
      empty: "No anomaly detection results are saved for this dataset yet. Run an analysis to see detected anomalies.",
    },
    recommendations: {
      title: "AI Recommendations",
      description: "Review recommendations generated from the dataset analysis.",
      icon: Lightbulb,
      color: "purple",
      data: asObject(savedResult.recommendations),
      empty: "No recommendations are saved for this dataset yet. Run an analysis to generate recommendations.",
    },
  }[type] || {
    title: titleCase(type),
    description: "Dataset analysis results.",
    icon: Activity,
    color: "blue",
    data: {},
    empty: "No results are available for this feature.",
  };

  const Icon = config.icon;
  const details = flattenData(config.data);
  const hasData = Object.keys(config.data).length > 0;

  const recommendationItems = Array.isArray(config.data)
    ? config.data
    : Array.isArray(config.data.recommendations)
      ? config.data.recommendations
      : Array.isArray(config.data.items)
        ? config.data.items
        : null;

  const anomalySummary = type === "anomalies"
    ? firstValue(
        config.data.anomaly_count,
        config.data.total_anomalies,
        config.data.anomalies_detected,
        asObject(config.data.ensemble).anomaly_count
      )
    : null;

    const driftResults =
  type === "drift" && Array.isArray(config.data.results)
    ? config.data.results
    : [];

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-900">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link
            to={`/datasets/${id}`}
            className="inline-flex items-center gap-2 text-sm text-blue-400 transition hover:text-blue-300"
          >
            <ArrowLeft size={17} />
            Back to Dataset
          </Link>
          <span className="text-xs text-slate-500">DataGuard Analysis</span>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-blue-400">
              {datasetName}
            </p>
            <h1 className="text-3xl font-bold">{config.title}</h1>
            <p className="mt-2 text-sm text-slate-400">{config.description}</p>
          </div>
          <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-3 text-sm text-slate-300">
            <Database size={17} className="text-blue-400" />
            Backend analysis
          </div>
        </div>

        {!hasData ? (
          <section className="rounded-2xl border border-slate-800 bg-slate-900 p-8">
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800">
                <Icon size={25} className="text-slate-300" />
              </div>
              <h2 className="text-lg font-semibold">Analysis not available yet</h2>
              <p className="mt-2 text-sm leading-6 text-slate-400">{config.empty}</p>
              <Link
                to={`/datasets/${id}`}
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-500"
              >
                <ArrowLeft size={16} />
                Return to Dataset
              </Link>
            </div>
          </section>
        ) : (
          <>
            {type === "anomalies" && anomalySummary !== null && (
              <section className="mb-6 rounded-xl border border-amber-500/20 bg-amber-500/5 p-5">
                <p className="text-sm text-slate-400">Detected anomalies</p>
                <p className="mt-1 text-3xl font-bold text-amber-400">{formatValue(anomalySummary)}</p>
              </section>
            )}

            {type === "drift" && driftResults.length > 0 ? (
  <section className="space-y-6">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[
        { label: "Drift Percentage", value: config.data.drift_percentage, suffix: "%" },
        { label: "Missingness Drift", value: config.data.missingness_drift_percentage, suffix: "%" },
        { label: "Overall Severity", value: config.data.overall_severity },
        { label: "Affected Features", value: config.data.affected_features },
      ].map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-slate-800 bg-slate-900 p-5"
        >
          <p className="text-sm text-slate-400">{item.label}</p>
          <p className="mt-2 text-2xl font-bold text-white">
            {formatValue(item.value)}
            {item.suffix && item.value !== undefined ? item.suffix : ""}
          </p>
        </div>
      ))}
    </div>

    <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
      <div className="border-b border-slate-800 px-5 py-4">
        <h2 className="font-semibold">Feature-wise Drift Analysis</h2>
        <p className="mt-1 text-xs text-slate-400">
          Statistical drift results returned by the backend
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[950px] text-left text-sm">
          <thead className="bg-slate-800/70 text-slate-400">
            <tr>
              {[
                "Feature",
                "Type",
                "Method",
                "KS Score",
                "P-Value",
                "PSI Score",
                "PSI Threshold",
                "Severity",
              ].map((heading) => (
                <th key={heading} className="px-4 py-4 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-800">
            {driftResults.map((result, index) => {
              const item = asObject(result);

              return (
                <tr
                  key={`${item.column || "feature"}-${index}`}
                  className="transition hover:bg-slate-800/40"
                >
                  <td className="px-4 py-4 font-medium text-white">
                    {formatValue(item.column)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatValue(item.type)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatValue(item.method)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatDriftNumber(item.ks_score)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatDriftNumber(item.p_value)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatDriftNumber(item.psi)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatDriftNumber(item.psi_threshold)}
                  </td>
                  <td className="px-4 py-4 text-slate-300">
                    {formatValue(
                      firstValue(
                        item.psi_severity,
                        item.severity,
                        item.drift_status,
                        item.status
                      )
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  </section>
) : type === "recommendations" && recommendationItems ? (
              <section className="grid gap-4 md:grid-cols-2">
                {recommendationItems.map((item, index) => {
                  const recommendation = asObject(item);
                  const text = typeof item === "string"
                    ? item
                    : firstValue(recommendation.recommendation, recommendation.message, recommendation.description, recommendation.action, "");
                  return (
                    <article key={index} className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                      <div className="mb-3 flex items-center gap-2 text-purple-400">
                        <Lightbulb size={18} />
                        <span className="text-xs font-semibold uppercase tracking-wide">Recommendation {index + 1}</span>
                      </div>
                      <p className="text-sm leading-6 text-slate-200">
                        {text || Object.entries(recommendation).map(([key, value]) => `${titleCase(key)}: ${formatValue(value)}`).join(" • ")}
                      </p>
                    </article>
                  );
                })}
                
              </section>
            ) : (
              <section className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">
                <div className="flex items-center gap-3 border-b border-slate-800 px-5 py-4">
                  <FileText size={18} className="text-blue-400" />
                  <div>
                    <h2 className="font-semibold">Analysis results</h2>
                    <p className="mt-1 text-xs text-slate-500">Values returned in the saved backend response</p>
                  </div>
                </div>
                {details.length ? (
                  <div className="grid gap-px bg-slate-800 sm:grid-cols-2 lg:grid-cols-3">
                    {details.map((item, index) => (
                      <div key={`${item.label}-${index}`} className="bg-slate-900 p-5">
                        <p className="text-xs text-slate-500">{item.label}</p>
                        <p className="mt-2 break-words text-lg font-semibold text-slate-100">
                          {formatValue(item.value)}
                        </p>
                        {Array.isArray(item.value) && item.value.length > 0 && (
                          <p className="mt-1 text-xs text-slate-500">
                            {item.value.slice(0, 5).map((entry) =>
                              typeof entry === "object" ? JSON.stringify(entry) : String(entry)
                            ).join(", ")}
                            {item.value.length > 5 ? "…" : ""}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-sm text-slate-400">The backend returned an empty result for this section.</div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default FeaturePage;
