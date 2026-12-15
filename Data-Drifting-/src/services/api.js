
import { authClient } from "../auth";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

export async function apiRequest(endpoint, options = {}) {
  // Check backend URL
  if (!API_BASE_URL) {
    throw new Error(
      "Backend URL is not configured. Check VITE_API_BASE_URL in your .env file."
    );
  }

  // Get JWT from Neon Auth
  let token;

  try {
    const result = await authClient.token();

    if (result?.error) {
      throw new Error(
        result.error.message || "Unable to retrieve login token."
      );
    }

    token = result?.data?.token;

    if (!token) {
      throw new Error(
        "No authentication token found. Please sign in again."
      );
    }
  } catch (error) {
    console.error("Neon Auth token error:", error);
    throw new Error(error.message || "Could not retrieve authentication token.");
  }

  // Detect file uploads
  const isFormData = options.body instanceof FormData;

  // Prepare headers
  const headers = {
    ...options.headers,
    Authorization: `Bearer ${token}`,
  };

  // Set JSON content type only for JSON requests
  if (!isFormData && options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  // Build request URL
  const baseUrl = API_BASE_URL.replace(/\/+$/, "");
  const cleanEndpoint = endpoint.replace(/^\/+/, "");
  const requestUrl = `${baseUrl}/${cleanEndpoint}`;

  try {
    const response = await fetch(requestUrl, {
      ...options,
      headers,
    });

    // Read response body once
    const responseText = await response.text();

    // Show actual backend authentication error
    if (response.status === 401) {
      console.error("Backend authentication error:", responseText);

      let detail = responseText;

      try {
        const errorData = JSON.parse(responseText);
        detail = errorData.detail || responseText;
      } catch {
        // Keep original response text
      }

      throw new Error(`401 Authentication Error: ${detail}`);
    }

    if (response.status === 403) {
      throw new Error(
        "You do not have permission to perform this action."
      );
    }

    if (!response.ok) {
      throw new Error(
        responseText || `API Error: ${response.status}`
      );
    }

    if (response.status === 204 || !responseText) {
      return null;
    }

    try {
      return JSON.parse(responseText);
    } catch {
      return responseText;
    }

  } catch (error) {
    console.error("API Request Failed:", {
      url: requestUrl,
      message: error.message,
    });

    throw error;
  }
}
