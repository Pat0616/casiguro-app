/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Backend base URL (falls back to http://localhost:5000), or "/" to call /api on the frontend's own site (vercel.json forwards it) */
  readonly VITE_API_URL?: string;
  /** Live-update (Socket.IO) server; defaults to VITE_API_URL. Required when VITE_API_URL is "/" (Vercel forwarding) */
  readonly VITE_SOCKET_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
