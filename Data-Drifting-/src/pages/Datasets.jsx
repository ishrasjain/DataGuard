
import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../services/api";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Plus,
  Database,
  ArrowUpRight,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Filter,
  Activity,
  FileText,
  Users,
  Clock,
  ArrowLeft,
  Upload,
  X,
} from "lucide-react";

const relativeTime = (value, now = Date.now()) => {
  if (!value) return "Time unavailable";
  const date = typeof value === "number" ? new Date(value < 1e12 ? value * 1000 : value) : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const seconds = Math.max(0, Math.floor((now - date.getTime()) / 1000));
  if (seconds < 45) return "Just now";
  if (seconds < 90) return "1 min ago";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 5400) return "1 hour ago";
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
  if (seconds < 129600) return "Yesterday";
  if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;
  return date.toLocaleDateString();
};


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

function getSavedAnalysis(saved) {
  return saved?.result || saved?.analysis || saved?.backend_result || saved || {};
}

function getSavedRows(saved) {
  const result = getSavedAnalysis(saved);
  const rows = firstNumber(
    result.dataset?.rows, result.dataset?.row_count, result.dataset?.total_rows,
    result.metadata?.rows, result.metadata?.row_count,
    saved.dataset?.rows, saved.dataset?.row_count,
    saved.records, saved.row_count, saved.total_records, saved.total_rows
  );
  return rows === null ? 0 : rows;
}

function getSavedQuality(saved) {
  const result = getSavedAnalysis(saved);
  const quality = result.data_quality || saved.data_quality || {};
  return firstNumber(
    quality.overall_quality_score,
    quality.quality_score,
    quality.overall_score,
    result.health_score?.health_score
  );
}

function getSavedDrift(saved) {
  const result = getSavedAnalysis(saved);
  const drift = result.drift || saved.drift || {};
  const score = firstNumber(
    drift.drift_score,
    drift.overall_drift_score,
    drift.drift_percentage,
    drift.score,
    typeof drift.overall_drift === "number" || typeof drift.overall_drift === "string"
      ? drift.overall_drift
      : null
  );
  const level = drift.drift_level || drift.severity;
  if (level) return String(level);
  if (score === null) return "Pending";
  return score >= 20 ? "High" : score >= 5 ? "Medium" : "Low";
}

function getDatasetStatus(quality, drift, saved) {
  const result = getSavedAnalysis(saved);
  const baselineCreated = Boolean(result.baseline?.created || saved.baseline?.created);
  const status = String(result.status || saved.status || "").toUpperCase();
  if (status === "ERROR") return "Error";
  if (status === "CRITICAL") return "Critical";
  if (status === "GOOD" || status === "SUCCESS") return "Healthy";
  if ((baselineCreated || getSavedRows(saved) > 0) && quality === null) return "Baseline Created";
  if (quality === null) return "Pending";
  if (quality < 70 || drift === "High") return "Critical";
  if (quality < 90 || drift === "Medium") return "Warning";
  return "Healthy";
}

function readSavedDatasets() {
  const byId = new Map();
  try {
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (!key?.startsWith("dataset_")) continue;
      try {
        const saved = JSON.parse(localStorage.getItem(key) || "null");
        if (!saved || typeof saved !== "object") continue;

        const result = getSavedAnalysis(saved);
        const id = String(saved.dataset_id || saved.id || key.slice("dataset_".length));
        const name = saved.dataset_name || saved.name || saved.filename || saved.fileName;
        const quality = getSavedQuality(saved);
        const drift = getSavedDrift(saved);
        const records = getSavedRows(saved);
        const hasBaseline = Boolean(result.baseline?.created || saved.baseline?.created);
        const hasAnalysis = Boolean(
          result.data_quality || result.drift || result.anomaly_detection ||
          result.recommendations || result.health_score || saved.data_quality ||
          saved.drift || saved.anomaly_detection || saved.recommendations
        );

        // Ignore stale empty entries created during earlier testing.
        if (!name || (records <= 0 && quality === null && !hasBaseline && !hasAnalysis)) continue;

        const timestamp = saved.analyzed_at || saved.uploaded_at || saved.updatedAt || saved.created_at || null;
        const item = {
          id, name, description: saved.description || "", records, quality, drift,
          status: getDatasetStatus(quality, drift, saved),
          updatedAt: timestamp,
          updated: timestamp ? relativeTime(timestamp) : "Time unavailable",
          fileName: saved.filename || saved.fileName || "",
          saved,
        };

        // Dataset IDs are schema-based; retain only the newest response per ID.
        const previous = byId.get(id);
        const currentTime = timestamp ? new Date(timestamp).getTime() : 0;
        const previousTime = previous?.updatedAt ? new Date(previous.updatedAt).getTime() : 0;
        if (!previous || currentTime >= previousTime || !Number.isFinite(previousTime)) {
          byId.set(id, item);
        }
      } catch {
        // Skip malformed entries without breaking the dataset page.
      }
    }
  } catch {
    return [];
  }

  return Array.from(byId.values()).sort((a, b) => {
    const aTime = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
    const bTime = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });
}


function Datasets() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const [clockNow, setClockNow] = useState(Date.now());

  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(Date.now()), 60000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const refreshDatasets = () => setAllDatasets(readSavedDatasets());
    window.addEventListener("storage", refreshDatasets);
    window.addEventListener("focus", refreshDatasets);
    return () => {
      window.removeEventListener("storage", refreshDatasets);
      window.removeEventListener("focus", refreshDatasets);
    };
  }, []);

  const [allDatasets, setAllDatasets] = useState(readSavedDatasets);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All");
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [datasetName, setDatasetName] = useState("");
  const [datasetDescription, setDatasetDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [isUploading, setIsUploading] = useState(false);

  const filteredDatasets = useMemo(() => {
    const safeDatasets = Array.isArray(allDatasets) ? allDatasets : [];
    const searchText = String(search ?? "").toLowerCase();

    return safeDatasets.filter((dataset) => {
      const name = String(dataset?.name ?? dataset?.dataset_name ?? "Unnamed dataset");
      const description = String(dataset?.description ?? "");
      const status = String(dataset?.status ?? "Warning");

      const matchesSearch =
        name.toLowerCase().includes(searchText) ||
        description.toLowerCase().includes(searchText);

      const matchesFilter = filter === "All" || status === filter;

      return matchesSearch && matchesFilter;
    });
  }, [allDatasets, search, filter]);

 const handleFileChange = (event) => {
  const file = event.target.files?.[0] ?? null;

  setSelectedFile(file);
  setUploadError("");
  setUploadMessage("");

  if (file && !file.name.toLowerCase().endsWith(".csv")) {
    setUploadError("Please select a CSV file only.");
    setSelectedFile(null);
    event.target.value = "";
  }
};

  

const handleAddDataset = async (event) => {
  event.preventDefault();

  setUploadError("");
  setUploadMessage("");

  if (!datasetName.trim()) {
    setUploadError("Please enter a dataset name.");
    return;
  }

  if (!selectedFile || !selectedFile.name.toLowerCase().endsWith(".csv")) {
    setUploadError("Please choose a CSV file.");
    return;
  }

  const formData = new FormData();
  formData.append("file", selectedFile);
  formData.append("dataset_name", datasetName.trim());

  try {
    setIsUploading(true);

    const result = await apiRequest("/analyze", {
      method: "POST",
      body: formData,
    });

    // Backend can return an error with HTTP 200
    if (result?.status === "ERROR") {
      throw new Error(result.message || "Analysis failed.");
    }

    // Do not create fake IDs
    if (!result?.dataset_id) {
      throw new Error("Backend response is missing dataset_id.");
    }

    const datasetId = String(result.dataset_id);

    const savedResult = {
      ...result,
      dataset_id: datasetId,
      dataset_name: result.dataset_name || datasetName.trim(),
      description:
        datasetDescription.trim() ||
        `Uploaded file: ${selectedFile.name}`,
      filename: result.filename || selectedFile.name,
      analyzed_at: result.analyzed_at || result.timestamp || new Date().toISOString(),
      uploaded_at: result.uploaded_at || new Date().toISOString(),
    };

    localStorage.setItem(
      `dataset_${datasetId}`,
      JSON.stringify(savedResult)
    );

    // Re-read the canonical saved dataset so list and dashboard use identical backend data.
    setAllDatasets(readSavedDatasets());

    setSearch("");
    setFilter("All");
    setDatasetName("");
    setDatasetDescription("");
    setSelectedFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }

    setShowUploadForm(false);

    setUploadMessage(
      result.baseline?.created
        ? "Baseline created successfully! Upload another CSV with the same columns to run AI analysis."
        : "Dataset uploaded and analysis completed successfully!"
    );

  } catch (error) {
    setUploadError(
      error.message || "Upload failed. Please try again."
    );
  } finally {
    setIsUploading(false);
  }
};



  const safeAllDatasets = Array.isArray(allDatasets) ? allDatasets : [];

  const healthyCount = safeAllDatasets.filter(
    (dataset) => dataset?.status === "Healthy"
  ).length;

  const attentionCount = safeAllDatasets.filter(
    (dataset) =>
      dataset?.status === "Warning" ||
      dataset?.status === "Critical"
  ).length;

  const totalRecords = safeAllDatasets.reduce((total, dataset) => {
    const count = Number(dataset?.records);
    return total + (Number.isFinite(count) ? count : 0);
  }, 0);
  const totalRecordsLabel = totalRecords.toLocaleString();

  return (
    <div className="min-h-screen bg-slate-950 text-white">

      {/* HEADER */}
      <header className="flex flex-col gap-4 border-b border-slate-800 bg-slate-900 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">

        <div className="flex items-start gap-3">

          <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="mt-1 inline-flex shrink-0 items-center gap-2 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200 transition hover:bg-slate-800"
          >
            <ArrowLeft size={16} />
            <span>Back to Dashboard</span>
          </button>

          <div>
            <p className="text-xs uppercase tracking-wider text-blue-400">
              Data Management
            </p>

            <h1 className="mt-1 text-xl font-bold sm:text-2xl">
              Healthcare Datasets
            </h1>
          </div>

        </div>

        <button
          type="button"
          onClick={() => {
            setUploadError("");
            setUploadMessage("");
            setShowUploadForm(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium shadow-lg shadow-blue-600/20 transition hover:bg-blue-500"
        >
          <Plus size={17} />
          Add Dataset
        </button>

      </header>

      {/* MAIN CONTENT */}
      <main className="p-4 sm:p-6 lg:p-8">

        <div className="mb-8">
          <h2 className="text-xl font-semibold">
            Monitored Healthcare Data
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Monitor the quality, reliability and distribution of healthcare datasets.
          </p>
        </div>

        {/* SUCCESS MESSAGE */}
        {uploadMessage && (
          <div
            role="status"
            className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-emerald-700/50 bg-emerald-500/10 p-3 text-sm text-emerald-300"
          >
            <span>{uploadMessage}</span>

            <button
              type="button"
              aria-label="Dismiss message"
              onClick={() => setUploadMessage("")}
              className="shrink-0 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* SUMMARY CARDS */}
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <SummaryCard
            icon={<Database size={19} className="text-blue-400" />}
            label="Total Datasets"
            value={allDatasets.length}
            iconBg="bg-blue-500/10"
          />

          <SummaryCard
            icon={<CheckCircle2 size={19} className="text-emerald-400" />}
            label="Healthy"
            value={healthyCount}
            iconBg="bg-emerald-500/10"
          />

          <SummaryCard
            icon={<AlertTriangle size={19} className="text-amber-400" />}
            label="Needs Attention"
            value={attentionCount}
            iconBg="bg-amber-500/10"
          />

          <SummaryCard
            icon={<Users size={19} className="text-purple-400" />}
            label="Total Records"
            value={totalRecordsLabel}
            iconBg="bg-purple-500/10"
          />

        </div>

        {/* SEARCH AND FILTER */}
        <div className="mb-5 rounded-xl border border-slate-800 bg-slate-900 p-4">

          <div className="flex flex-col justify-between gap-3 lg:flex-row">

            <div className="relative w-full lg:max-w-sm">

              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search healthcare datasets..."
                aria-label="Search healthcare datasets"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500"
              />

            </div>

            <div className="flex items-center gap-2">

              <Filter size={16} className="text-slate-500" />

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                aria-label="Filter datasets by status"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-4 py-2.5 text-sm text-slate-300 outline-none focus:border-blue-500 sm:w-auto"
              >
                <option value="All">All Status</option>
                <option value="Healthy">Healthy</option>
                <option value="Warning">Warning</option>
                <option value="Critical">Critical</option>
              </select>

            </div>

          </div>
        </div>

        {/* DATASET TABLE */}
        <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-900">

          <div className="flex flex-col gap-3 border-b border-slate-800 px-4 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">

            <div>
              <h2 className="font-semibold">
                Dataset Health
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Latest backend analysis for uploaded datasets
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Activity size={14} />
              Backend data
            </div>

          </div>

          <div className="overflow-x-auto">

            <table className="w-full min-w-[850px]">

              <thead>
                <tr className="border-b border-slate-800 text-left">

                  {[
                    "Dataset",
                    "Records",
                    "Quality",
                    "Drift",
                    "Status",
                    "Last Checked",
                    "",
                  ].map((heading, index) => (
                    <th
                      key={`${heading}-${index}`}
                      className="px-6 py-4 text-xs font-medium text-slate-500"
                    >
                      {heading}
                    </th>
                  ))}

                </tr>
              </thead>

              <tbody>

                {filteredDatasets.map((dataset, index) => (

                  <tr
                    key={dataset?.id ?? `dataset-${index}`}
                    className="border-b border-slate-800/60 transition hover:bg-slate-800/30"
                  >

                    {/* DATASET NAME */}
                    <td className="px-6 py-5">

                      <div className="flex items-center gap-3">

                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-500/10">
                          <FileText size={18} className="text-blue-400" />
                        </div>

                        <div>
                          <p className="text-sm font-medium">
                            {dataset?.name ?? dataset?.dataset_name ?? "Unnamed dataset"}
                          </p>

                          <p className="mt-1 max-w-xs text-xs text-slate-500">
                            {dataset?.description ?? ""}
                          </p>

                          {dataset.fileName && (
                            <p className="mt-1 text-xs text-slate-600">
                              File: {dataset.fileName}
                            </p>
                          )}
                        </div>

                      </div>
                    </td>

                    {/* RECORDS */}
                    <td className="px-6 py-5 text-sm text-slate-400">
                      {Number(dataset?.records ?? 0).toLocaleString()}
                    </td>

                    {/* QUALITY */}
                    <td className="px-6 py-5">

                      {dataset?.quality !== null && dataset?.quality !== undefined ? (

                        <div className="flex items-center gap-3">

                          <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-800">

                            <div
                              className={`h-full rounded-full ${
                                Number(dataset.quality) >= 90
                                  ? "bg-emerald-500"
                                  : Number(dataset.quality) >= 85
                                  ? "bg-amber-500"
                                  : "bg-red-500"
                              }`}
                              style={{
                                width: `${Math.max(0, Math.min(100, Number(dataset.quality)))}%`,
                              }}
                            />

                          </div>

                          <span className="text-sm text-slate-300">
                            {Number(dataset.quality).toFixed(1)}%
                          </span>

                        </div>

                      ) : (
                        <span className="text-sm text-slate-500">
                          Pending
                        </span>
                      )}

                    </td>

                    {/* DRIFT */}
                    <td className="px-6 py-5">

                      <span
                        className={`rounded-full px-2.5 py-1 text-xs ${
                          dataset?.drift === "Low"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : dataset?.drift === "Medium"
                            ? "bg-amber-500/10 text-amber-400"
                            : dataset?.drift === "High"
                            ? "bg-red-500/10 text-red-400"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {dataset?.drift ?? "Pending"}
                      </span>

                    </td>

                    {/* STATUS */}
                    <td className="px-6 py-5">

                      <div className="flex items-center gap-2">

                        {dataset?.status === "Healthy" && (
                          <CheckCircle2
                            size={16}
                            className="text-emerald-400"
                          />
                        )}

                        {dataset?.status === "Warning" && (
                          <AlertTriangle
                            size={16}
                            className="text-amber-400"
                          />
                        )}

                        {dataset?.status === "Critical" && (
                          <XCircle
                            size={16}
                            className="text-red-400"
                          />
                        )}

                        <span className="text-sm text-slate-300">
                          {dataset?.status ?? "Pending"}
                        </span>

                      </div>

                    </td>

                    {/* LAST CHECKED */}
                    <td className="px-6 py-5">

                      <div className="flex items-center gap-2 text-sm text-slate-500">
                        <Clock size={14} />
                        <span title={dataset?.updatedAt ? new Date(dataset.updatedAt).toLocaleString() : dataset?.updated}>
                          {dataset?.updatedAt ? relativeTime(dataset.updatedAt, clockNow) : dataset?.updated ?? "Time unavailable"}
                        </span>
                      </div>

                    </td>

                    {/* VIEW */}
                    <td className="px-6 py-5">

                      <button
                        type="button"
                        onClick={() => navigate(`/datasets/${dataset?.id}`)}
                        className="flex items-center gap-1 text-xs text-blue-400 transition hover:text-blue-300"
                      >
                        View
                        <ArrowUpRight size={14} />
                      </button>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

          {/* EMPTY RESULT */}
          {filteredDatasets.length === 0 && (

            <div className="py-16 text-center">

              <Database
                size={32}
                className="mx-auto text-slate-700"
              />

              <p className="mt-4 text-slate-400">
                No uploaded datasets found
              </p>

              <p className="mt-1 text-xs text-slate-600">
                Upload a CSV file to begin, or change your search or filter.
              </p>

            </div>

          )}

        </div>

        {/* FOOTER */}
        <div className="mt-5 flex flex-col gap-2 text-xs text-slate-600 sm:flex-row sm:items-center sm:justify-between">

          <p>
            Showing {filteredDatasets.length} of {allDatasets.length} datasets
          </p>

          <p>
            Backend-connected dataset monitoring
          </p>

        </div>

      </main>

      {/* ADD DATASET POPUP */}
      {showUploadForm && (

        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowUploadForm(false);
            }
          }}
        >

          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-dataset-title"
            className="my-auto w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-2xl sm:p-6"
          >

            <div className="mb-5 flex items-start justify-between gap-3">

              <div>
                <h2
                  id="upload-dataset-title"
                  className="text-lg font-semibold"
                >
                  Add Healthcare Dataset
                </h2>

                <p className="mt-1 text-sm text-slate-400">
                  Upload a CSV file to analyse it with the DataGuard backend.
                </p>
              </div>

              <button
                type="button"
                aria-label="Close upload form"
                onClick={() => setShowUploadForm(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X size={18} />
              </button>

            </div>

            <form
              onSubmit={handleAddDataset}
              className="space-y-4"
            >

              {/* DATASET NAME */}
              <div>

                <label
                  htmlFor="dataset-name"
                  className="mb-1.5 block text-sm text-slate-300"
                >
                  Dataset name *
                </label>

                <input
                  id="dataset-name"
                  type="text"
                  value={datasetName}
                  onChange={(event) => setDatasetName(event.target.value)}
                  placeholder="e.g. Patient Follow-up Records"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500"
                />

              </div>

              {/* DESCRIPTION */}
              <div>

                <label
                  htmlFor="dataset-description"
                  className="mb-1.5 block text-sm text-slate-300"
                >
                  Description (optional)
                </label>

                <textarea
                  id="dataset-description"
                  value={datasetDescription}
                  onChange={(event) => setDatasetDescription(event.target.value)}
                  rows={3}
                  placeholder="Briefly describe this dataset"
                  className="w-full resize-y rounded-lg border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none placeholder:text-slate-600 focus:border-blue-500"
                />

              </div>

              {/* FILE INPUT */}
              <div>

                <span className="mb-1.5 block text-sm text-slate-300">
                  Dataset file *
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="block w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 text-sm text-slate-300 file:mr-3 file:border-0 file:bg-slate-800 file:px-3 file:py-2.5 file:text-slate-200 hover:file:bg-slate-700"
                />

                <p className="mt-1.5 text-xs text-slate-500">
                  Supported format: .csv only
                </p>

                {selectedFile && !uploadError && (
                  <p className="mt-2 flex items-center gap-2 text-xs text-emerald-300">
                    <Upload size={14} />
                    {selectedFile.name}
                  </p>
                )}

              </div>

              {/* ERROR MESSAGE */}
              {uploadError && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-500/10 p-3 text-sm text-red-300"
                >
                  {uploadError}
                </p>
              )}

              {/* FORM BUTTONS */}
              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={() => setShowUploadForm(false)}
                  className="rounded-lg border border-slate-700 px-4 py-2.5 text-sm text-slate-300 transition hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isUploading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Upload size={16} />
                  {isUploading ? "Uploading..." : "Upload Dataset"}
                </button>

              </div>

            </form>

          </section>

        </div>

      )}

    </div>
  );
}

// SUMMARY CARD COMPONENT
function SummaryCard({ icon, label, value, iconBg }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">

      <div className="flex items-center gap-3">

        <div
          className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconBg}`}
        >
          {icon}
        </div>

        <div>
          <p className="text-xs text-slate-500">
            {label}
          </p>

          <p className="text-2xl font-bold">
            {value}
          </p>
        </div>

      </div>

    </div>
  );
}

export default Datasets;
