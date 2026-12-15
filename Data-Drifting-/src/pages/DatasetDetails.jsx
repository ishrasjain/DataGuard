import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Database,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
  Activity,
  FileText,
  Users,
  Clock,
  CheckCircle2,
  AlertCircle,
  MoreHorizontal,
} from "lucide-react";

const asObject = (value) =>
  value && typeof value === "object" && !Array.isArray(value) ? value : {};

const firstValue = (...values) =>
  values.find((value) => value !== undefined && value !== null && value !== "");

const toNumber = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[%,$\s]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
};

const formatNumber = (value) => {
  const number = toNumber(value);
  return number === null ? "0" : number.toLocaleString();
};

const formatPercent = (value) => {
  const number = toNumber(value);
  return number === null ? "0%" : `${number.toFixed(1)}%`;
};

const titleCase = (value) =>
  String(value)
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const displayValue = (value) => {
  if (value === null || value === undefined || value === "") return "0";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (Array.isArray(value)) return value.length ? value.join(", ") : "None";
  if (typeof value === "object") return "[Details shown below]";
  return String(value);
};

const toDate = (value) => {
  if (value === null || value === undefined || value === "" || value === "0" || value === 0) return null;
  const date = typeof value === "number"
    ? new Date(value < 1e12 ? value * 1000 : value)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const getRelativeTime = (value, now = Date.now()) => {
  const date = toDate(value);
  if (!date) return "Time unavailable";
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  if (seconds < 45) return "Just now";
  if (seconds < 90) return "1 min ago";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 5400) return "1 hour ago";
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  if (seconds < 129600) return "Yesterday";
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;
  return date.toLocaleString();
};

const flattenEntries = (value, prefix = "") => {
  if (Array.isArray(value)) {
    return value.map((item, index) => [prefix ? `${prefix} ${index + 1}` : `Item ${index + 1}`, item]);
  }
  if (!value || typeof value !== "object") return prefix ? [[prefix, value]] : [];
  return Object.entries(value).flatMap(([key, item]) => {
    const label = prefix ? `${prefix} / ${titleCase(key)}` : titleCase(key);
    if (item && typeof item === "object") return flattenEntries(item, label);
    return [[label, item]];
  });
};

function DatasetDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [clockNow, setClockNow] = useState(Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  const result = useMemo(() => {
    try {
      const raw = window.localStorage.getItem(`dataset_${id}`);
      return raw ? asObject(JSON.parse(raw)) : {};
    } catch (error) {
      console.error("Could not read saved dataset analysis:", error);
      return {};
    }
  }, [id]);

  const datasetInfo = asObject(result.dataset);
  const qualityInfo = asObject(result.data_quality);
  const driftInfo = asObject(result.drift);
  const healthInfo = asObject(result.health_score);
  const anomalyInfo = asObject(result.anomaly_detection);
  const ensembleInfo = asObject(anomalyInfo.ensemble);
  const autoencoderInfo = asObject(anomalyInfo.autoencoder);
  const isolationInfo = asObject(anomalyInfo.isolation_forest);
  const baselineInfo = asObject(result.baseline);

  const datasetName = firstValue(result.dataset_name, result.filename, "0");
  const description = firstValue(
    result.description,
    result.filename ? `Uploaded file: ${result.filename}` : "0"
  );

  const rows = firstValue(
    datasetInfo.rows,
    datasetInfo.total_rows,
    datasetInfo.record_count
  );
  const columns = firstValue(
    datasetInfo.columns,
    Array.isArray(datasetInfo.column_names)
      ? datasetInfo.column_names.length
      : null,
    datasetInfo.total_columns
  );

  const qualityScore = toNumber(
    firstValue(
      qualityInfo.overall_quality_score,
      qualityInfo.quality_score,
      qualityInfo.score,
      healthInfo.quality_score,
      healthInfo.components?.quality_score
    )
  );

  // Do not treat drift_score as a percentage: some backends use it as a
  // similarity/health score. Only use fields explicitly named as percentages.
  const driftPercentage = toNumber(
    firstValue(
      driftInfo.drift_percentage,
      driftInfo.drift_percent,
      driftInfo.percentage,
      driftInfo.distribution_change_percentage
    )
  );
  const driftLevel = String(
    firstValue(driftInfo.drift_level, driftInfo.severity, driftInfo.level, "0")
  );

  const anomalyCount = firstValue(
    ensembleInfo.anomaly_count,
    ensembleInfo.total_anomalies,
    ensembleInfo.anomalies_detected,
    ensembleInfo.count,
    autoencoderInfo.anomaly_count,
    isolationInfo.anomaly_count,
    anomalyInfo.anomaly_count,
    anomalyInfo.total_anomalies,
    Array.isArray(ensembleInfo.anomalies)
      ? ensembleInfo.anomalies.length
      : null,
    0
  );

  const missingValue = firstValue(
    qualityInfo.missing_values_percentage,
    qualityInfo.missing_percentage,
    qualityInfo.missing_values,
    qualityInfo.missing_value_percentage,
    qualityInfo.dataset?.missing_percentage,
    0
  );
  const duplicateValue = firstValue(
    qualityInfo.duplicate_percentage,
    qualityInfo.duplicates_percentage,
    qualityInfo.duplicate_records_percentage,
    qualityInfo.duplicate_records,
    qualityInfo.dataset?.duplicate_row_percentage,
    0
  );

  const backendStatus = String(firstValue(result.status, "0")).toUpperCase();
  const healthLevel = String(
    firstValue(healthInfo.health_level, healthInfo.level, "")
  ).toUpperCase();
  const status =
    backendStatus === "GOOD" ||
    healthLevel === "EXCELLENT" ||
    healthLevel === "GOOD"
      ? "Healthy"
      : backendStatus === "CRITICAL" ||
          healthLevel === "CRITICAL" ||
          healthLevel === "POOR"
        ? "Critical"
        : "0";

  const hasAnalysis = Boolean(
    result.data_quality ||
      result.drift ||
      result.anomaly_detection ||
      result.health_score
  );
  const analysisTimestamp = firstValue(
    result.analyzed_at,
    result.analysis_timestamp,
    result.uploaded_at,
    result.created_at,
    result.timestamp
  );
  const updated = getRelativeTime(analysisTimestamp, clockNow);
  const exactUpdated = toDate(analysisTimestamp)?.toLocaleString() || "Timestamp not provided";
  const qualityMessage =
    qualityScore === null
      ? "0"
      : qualityScore >= 90
        ? "Excellent data quality"
        : qualityScore >= 75
          ? "Good data quality"
          : "Needs attention";

  const driftMessage =
    driftPercentage !== null
      ? `${formatNumber(driftPercentage)}% distribution change`
      : driftLevel !== "0"
        ? `${driftLevel} drift level`
        : "0 distribution change";

  const qualitySections = [
    { title: "Overall quality", data: pickFields(qualityInfo, ["overall_quality_score", "quality_score", "score", "quality_level"]) },
    { title: "Dataset summary", data: asObject(qualityInfo.dataset) },
    { title: "Quality dimensions", data: asObject(qualityInfo.dimensions) },
    { title: "Configuration", data: asObject(qualityInfo.config) },
  ].filter((section) => Object.keys(section.data).length > 0);

  const columnScores = asObject(qualityInfo.column_scores);
  const recommendationsData = result.recommendations;
  const recommendations = Array.isArray(recommendationsData)
    ? recommendationsData
    : Array.isArray(asObject(recommendationsData).recommendations)
      ? recommendationsData.recommendations
      : [];

  const getTab = (path) => navigate(`/datasets/${id}/${path}`);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="min-h-20 border-b border-slate-800 bg-slate-900 flex items-center justify-between px-5 md:px-8 py-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => navigate("/datasets")}
            className="w-9 h-9 rounded-lg border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition"
            aria-label="Back to datasets"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <Database size={17} className="text-blue-400" />
              <span className="text-xs text-slate-500">Healthcare Datasets</span>
            </div>
            <h1 className="text-xl font-bold mt-1">{datasetName}</h1>
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate("/datasets")}
          className="w-9 h-9 rounded-lg border border-slate-800 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition"
          aria-label="More options"
        >
          <MoreHorizontal size={18} />
        </button>
      </header>

      <main className="p-5 md:p-8">
        {!Object.keys(result).length && (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300">
            No saved analysis response was found for this dataset ID. Return to
            Datasets and upload the CSV again, then open its View page.
          </div>
        )}

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 mb-8">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <FileText size={23} className="text-blue-400" />
            </div>
            <div>
              <h2 className="text-2xl font-bold">{datasetName}</h2>
              <p className="text-sm text-slate-500 mt-1">{description}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${
                status === "Healthy"
                  ? "bg-emerald-500/10 text-emerald-400"
                  : status === "Critical"
                    ? "bg-red-500/10 text-red-400"
                    : "bg-slate-800 text-slate-300"
              }`}
            >
              {status === "Healthy" ? (
                <CheckCircle2 size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
              {status}
            </span>
            <span className="text-xs text-slate-500" title={exactUpdated}>Last checked {updated}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 mb-8">
          <StatCard
            icon={<Users size={19} className="text-blue-400" />}
            label="Total Records"
            value={formatNumber(rows)}
            note="Rows in uploaded CSV"
          />
          <StatCard
            icon={<ShieldCheck size={19} className="text-emerald-400" />}
            label="Quality Score"
            value={formatPercent(qualityScore)}
            note={qualityMessage}
          />
          <StatCard
            icon={<TrendingUp size={19} className="text-blue-400" />}
            label="Drift"
            value={formatPercent(driftPercentage)}
            note={driftMessage}
          />
          <StatCard
            icon={<AlertTriangle size={19} className="text-red-400" />}
            label="Detected Anomalies"
            value={formatNumber(anomalyCount)}
            note={hasAnalysis ? "From backend analysis" : "Analysis not available yet"}
          />
        </div>

        <div className="border-b border-slate-800 mb-6">
          <div className="flex gap-8 overflow-x-auto">
            <TabButton active label="Overview" onClick={() => navigate(`/datasets/${id}`)} />
            <TabButton label="Profiling" onClick={() => getTab("profiling")} />
            <TabButton label="Data Quality" onClick={() => getTab("quality")} />
            <TabButton label="Data Drift" onClick={() => getTab("drift")} />
            <TabButton label="Anomalies" onClick={() => getTab("anomalies")} />
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <section className="xl:col-span-2 bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-semibold">Dataset Overview</h2>
                <p className="text-xs text-slate-500 mt-1">
                  Summary from the uploaded CSV and backend response
                </p>
              </div>
              <Activity size={18} className="text-blue-400" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <InfoValue label="Total Columns" value={formatNumber(columns)} />
              <InfoValue
                label="Missing Values"
                value={typeof missingValue === "number" ? formatPercent(missingValue) : String(missingValue)}
              />
              <InfoValue
                label="Duplicate Records"
                value={typeof duplicateValue === "number" ? formatPercent(duplicateValue) : String(duplicateValue)}
              />
              <InfoValue
                label="Dataset Type"
                value={result.filename ? result.filename.split(".").pop().toUpperCase() : "0"}
              />
            </div>
            {Array.isArray(datasetInfo.column_names) && datasetInfo.column_names.length > 0 && (
              <div className="mt-6">
                <p className="text-xs text-slate-500 mb-2">Columns in uploaded dataset</p>
                <div className="flex flex-wrap gap-2">
                  {datasetInfo.column_names.map((column) => (
                    <span key={column} className="rounded-md bg-slate-800 px-2.5 py-1 text-xs text-slate-300">
                      {column}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                <Activity size={19} className="text-emerald-400" />
              </div>
              <div>
                <h2 className="font-semibold">Monitoring Status</h2>
                <p className="text-xs text-slate-500">Backend analysis status</p>
              </div>
            </div>
            <div className="space-y-5">
              <MonitoringRow label="Quality Monitoring" active={Boolean(result.data_quality)} />
              <MonitoringRow label="Drift Monitoring" active={Boolean(result.drift)} />
              <MonitoringRow label="Anomaly Detection" active={Boolean(result.anomaly_detection)} />
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-400">Last Analysis</span>
                <span className="flex items-center gap-1 text-xs text-slate-500">
                  <Clock size={14} />
                  {hasAnalysis ? "Completed" : baselineInfo.created ? "Baseline created" : "0"}
                </span>
              </div>
            </div>
          </section>
        </div>

        <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 mt-5">
          <div className="mb-5">
            <h2 className="font-semibold">Quality Table</h2>
            <p className="text-xs text-slate-500 mt-1">
              Structured values from the backend data_quality response.
            </p>
          </div>

          {qualitySections.length === 0 && Object.keys(columnScores).length === 0 ? (
            <p className="text-sm text-slate-400">No quality details returned by the backend.</p>
          ) : (
            <div className="space-y-6">
              {qualitySections.map((section) => (
                <DataObjectTable key={section.title} title={section.title} data={section.data} />
              ))}

              <TimelinessPanel data={asObject(qualityInfo.timeliness)} />

              {Object.keys(columnScores).length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-200 mb-3">Column Scores</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                      <thead>
                        <tr className="border-b border-slate-700 text-slate-400">
                          <th className="py-3 pr-4 font-medium">Column</th>
                          <th className="py-3 pr-4 font-medium">Total values</th>
                          <th className="py-3 pr-4 font-medium">Missing</th>
                          <th className="py-3 pr-4 font-medium">Invalid</th>
                          <th className="py-3 pr-4 font-medium">Outliers</th>
                          <th className="py-3 font-medium">Quality score</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(columnScores).map(([column, metrics]) => {
                          const item = asObject(metrics);
                          return (
                            <tr key={column} className="border-b border-slate-800/70 last:border-0">
                              <td className="py-3 pr-4 text-slate-300">{column}</td>
                              <td className="py-3 pr-4">{displayValue(item.total_values)}</td>
                              <td className="py-3 pr-4">{displayValue(item.missing_values)}</td>
                              <td className="py-3 pr-4">{displayValue(item.invalid_count)}</td>
                              <td className="py-3 pr-4">{displayValue(item.outlier_count)}</td>
                              <td className="py-3">{displayValue(item.quality_score)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 mt-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-semibold">Drift by Feature</h2>
              <p className="text-xs text-slate-500 mt-1">Feature-level details returned by the backend drift analysis.</p>
            </div>
            <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs text-blue-300">
              {flattenEntries(driftInfo).length} backend detail(s)
            </span>
          </div>
          {flattenEntries(driftInfo).length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead><tr className="border-b border-slate-700 text-slate-400"><th className="py-3 pr-4 font-medium">Feature / metric</th><th className="py-3 font-medium">Backend result</th></tr></thead>
                <tbody>{flattenEntries(driftInfo).map(([label, value]) => (
                  <tr key={label} className="border-b border-slate-800/70 last:border-0">
                    <td className="py-3 pr-4 text-slate-300">{label}</td>
                    <td className="py-3 text-white">{displayValue(value)}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No feature-level drift details were returned. The overall drift result is shown above.</p>
          )}
        </section>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-5">
          <SummaryCard
            title="Data Quality"
            subtitle={qualityScore === null ? "0 overall score" : `${formatPercent(qualityScore)} overall score`}
            label="Quality"
            value={qualityScore}
            color="emerald"
            icon={<ShieldCheck size={19} className="text-emerald-400" />}
          />
          <SummaryCard
            title="Data Drift"
            subtitle={driftMessage}
            label="Distribution change"
            value={driftPercentage}
            color="blue"
            icon={<TrendingUp size={19} className="text-blue-400" />}
          />
          <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-500/10 flex items-center justify-center">
                <AlertCircle size={19} className="text-red-400" />
              </div>
              <div>
                <h3 className="font-medium">Anomaly Detection</h3>
                <p className="text-xs text-slate-500 mt-1">
                  {formatNumber(anomalyCount)} detected anomalies
                </p>
              </div>
            </div>
            <p className="text-sm text-slate-300 mt-5">
              {hasAnalysis
                ? "Anomaly analysis was returned by the backend."
                : "Anomaly results will appear after the analysis response is available."}
            </p>
          </section>
        </div>

        <section className="bg-slate-900 border border-slate-800 rounded-xl p-6 mt-5">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-semibold">AI Recommendations</h2>
            <span className="text-xs text-slate-500">
              {recommendations.length} returned by backend
            </span>
          </div>
          {recommendations.length > 0 ? (
            <div className="space-y-3">
              {recommendations.map((item, index) => {
                const recommendation = asObject(item);
                const severity = String(recommendation.severity || "info").toLowerCase();
                const severityClass =
                  severity === "high" || severity === "critical"
                    ? "bg-red-500/10 text-red-300 border-red-500/20"
                    : severity === "moderate" || severity === "medium"
                      ? "bg-amber-500/10 text-amber-300 border-amber-500/20"
                      : "bg-blue-500/10 text-blue-300 border-blue-500/20";

                return (
                  <article
                    key={`${recommendation.title || "recommendation"}-${index}`}
                    className="rounded-lg border border-slate-800 bg-slate-950/50 p-4"
                  >
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <h3 className="font-medium text-white">
                        {recommendation.title || (typeof item === "string" ? item : `Recommendation ${index + 1}`)}
                      </h3>
                      {recommendation.severity && (
                        <span className={`rounded-full border px-2 py-0.5 text-xs capitalize ${severityClass}`}>
                          {severity}
                        </span>
                      )}
                      {recommendation.category && (
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs text-slate-400">
                          {recommendation.category}
                        </span>
                      )}
                    </div>
                    {recommendation.message && (
                      <p className="text-sm text-slate-300">{recommendation.message}</p>
                    )}
                    {recommendation.recommended_action && (
                      <div className="mt-3 rounded-md bg-slate-800/70 p-3">
                        <p className="text-xs font-medium text-slate-400 mb-1">Recommended action</p>
                        <p className="text-sm text-slate-200">{recommendation.recommended_action}</p>
                      </div>
                    )}
                    {typeof item === "string" && (
                      <p className="text-sm text-slate-300">{item}</p>
                    )}
                    {!recommendation.title &&
                      !recommendation.message &&
                      !recommendation.recommended_action &&
                      typeof item !== "string" && (
                        <DataObjectTable title="Details" data={recommendation} />
                      )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-slate-400">No recommendations were returned by the backend.</p>
          )}
        </section>
      </main>
    </div>
  );
}

function pickFields(source, keys) {
  const object = asObject(source);
  return keys.reduce((picked, key) => {
    if (object[key] !== undefined && object[key] !== null) picked[key] = object[key];
    return picked;
  }, {});
}

function TimelinessPanel({ data }) {
  const entries = Object.entries(data);
  const available = data.available === true || String(data.available).toLowerCase() === "yes";
  return (
    <section className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-200">Timeliness</h3>
          <p className="text-xs text-slate-500 mt-1">Checks whether records include usable date or time information.</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs ${available ? "bg-emerald-500/10 text-emerald-300" : "bg-slate-800 text-slate-300"}`}>
          {available ? "Timestamp available" : "Not measured — no timestamp field"}
        </span>
      </div>
      {entries.length > 0 && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {entries.map(([key, value]) => (
            <div key={key} className="rounded-lg bg-slate-900 px-3 py-2">
              <p className="text-xs text-slate-500">{titleCase(key)}</p>
              <p className="text-sm text-slate-200 mt-1">{displayValue(value)}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function DataObjectTable({ title, data }) {
  const entries = Object.entries(asObject(data));
  if (!entries.length) return null;

  return (
    <div>
      <h3 className="text-sm font-semibold text-slate-200 mb-3">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-slate-700 text-slate-400">
              <th className="py-3 pr-4 font-medium">Metric</th>
              <th className="py-3 font-medium">Backend value</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(([key, value]) => (
              <tr key={key} className="border-b border-slate-800/70 last:border-0">
                <td className="py-3 pr-4 text-slate-300">{titleCase(key)}</td>
                <td className="py-3 text-white">
                  {value && typeof value === "object" && !Array.isArray(value) ? (
                    <span className="text-slate-400">Structured details</span>
                  ) : (
                    displayValue(value)
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, note }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
      <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center">{icon}</div>
      <p className="text-xs text-slate-500 mt-5">{label}</p>
      <h3 className="text-2xl font-bold mt-1">{value}</h3>
      <p className="text-xs text-slate-500 mt-2">{note}</p>
    </div>
  );
}

function InfoValue({ label, value }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-semibold mt-1">{value}</p>
    </div>
  );
}

function MonitoringRow({ label, active }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm text-slate-400">{label}</span>
      <span className={`flex items-center gap-1 text-xs ${active ? "text-emerald-400" : "text-slate-500"}`}>
        {active ? <CheckCircle2 size={14} /> : <Clock size={14} />}
        {active ? "Active" : "Waiting"}
      </span>
    </div>
  );
}

function TabButton({ label, onClick, active = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`pb-4 text-sm font-medium whitespace-nowrap transition ${
        active ? "text-blue-400 border-b-2 border-blue-500" : "text-slate-500 hover:text-white"
      }`}
    >
      {label}
    </button>
  );
}

function SummaryCard({ title, subtitle, label, value, color, icon }) {
  const colorClasses = {
    emerald: { text: "text-emerald-400", bar: "bg-emerald-500" },
    blue: { text: "text-blue-400", bar: "bg-blue-500" },
  };
  const colors = colorClasses[color] || colorClasses.blue;
  const number = toNumber(value) ?? 0;
  const width = `${Math.max(0, Math.min(100, number))}%`;

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-xl p-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-slate-800 flex items-center justify-center">{icon}</div>
        <div>
          <h3 className="font-medium">{title}</h3>
          <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
        </div>
      </div>
      <div className="mt-5">
        <div className="flex justify-between text-xs mb-2">
          <span className="text-slate-500">{label}</span>
          <span className={colors.text}>{formatPercent(value)}</span>
        </div>
        <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
          <div className={`h-full ${colors.bar} rounded-full`} style={{ width }} />
        </div>
      </div>
    </section>
  );
}

export default DatasetDetails;
