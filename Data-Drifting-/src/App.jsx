
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

// Pages
import Login from "./pages/Login.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Datasets from "./pages/Datasets.jsx";
import DatasetDetails from "./pages/DatasetDetails.jsx";
import DataProfiling from "./pages/DataProfiling.jsx";
import DataQuality from "./pages/DataQuality.jsx";
import FeaturePage from "./pages/FeaturePage.jsx";
import Profile from "./pages/Profile.jsx";
import Settings from "./pages/Settings.jsx";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Home */}
        <Route
          path="/"
          element={<Navigate to="/login" replace />}
        />

        {/* Login */}
        <Route
          path="/login"
          element={<Login />}
        />

        {/* Dashboard */}
        <Route
          path="/dashboard"
          element={<Dashboard />}
        />

        {/* Datasets */}
        <Route
          path="/datasets"
          element={<Datasets />}
        />

        {/* Individual dataset */}
        <Route
          path="/datasets/:id"
          element={<DatasetDetails />}
        />

        {/* Data profiling */}
        <Route
          path="/datasets/:id/profiling"
          element={<DataProfiling />}
        />

        {/* Data quality */}
        <Route
          path="/datasets/:id/quality"
          element={<DataQuality />}
        />

        {/* Data drift */}
        <Route
          path="/datasets/:id/drift"
          element={<FeaturePage type="drift" />}
        />

        {/* Anomaly detection */}
        <Route
          path="/datasets/:id/anomalies"
          element={<FeaturePage type="anomalies" />}
        />

        {/* AI recommendations */}
        <Route
          path="/datasets/:id/recommendations"
          element={<FeaturePage type="recommendations" />}
        />

        {/* Profile */}
        <Route
          path="/profile"
          element={<Profile />}
        />

        {/* Settings */}
        <Route
          path="/settings"
          element={<Settings />}
        />

        {/* Unknown routes */}
        <Route
          path="*"
          element={<Navigate to="/dashboard" replace />}
        />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
