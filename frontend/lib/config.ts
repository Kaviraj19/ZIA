export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

// localStorage key for the persisted refresh token (survives reloads).
export const REFRESH_TOKEN_KEY = "zia.refreshToken";
