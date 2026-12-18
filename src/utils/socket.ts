// casiguro-app/src/utils/socket.ts
import { io, Socket } from "socket.io-client";
import type { AppNotification, Order } from "@/types";
import { BASE_URL } from "./RestAPI";

// Live updates connect straight to the backend: Vercel's /api forwarding can't carry WebSockets. The socket doesn't
// use the login cookie, so being on another site is fine here. VITE_SOCKET_URL is needed when VITE_API_URL is "/";
// otherwise it defaults to the API address.
function resolveSocketUrl(): string {
  const raw = (import.meta.env.VITE_SOCKET_URL || "").trim();
  if (!raw) {
    if (!BASE_URL) console.warn("VITE_API_URL is \"/\" but VITE_SOCKET_URL is not set; live updates won't connect.");
    return BASE_URL;
  }
  const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  return url.replace(/\/+$/, "");
}
const SOCKET_URL = resolveSocketUrl();

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      withCredentials: true,
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socket.on("connect", () => {
      console.log("[WebSocket] Connected to server:", socket?.id);
    });

    socket.on("disconnect", (reason) => {
      console.log("[WebSocket] Disconnected from server:", reason);
    });

    socket.on("connect_error", (error) => {
      console.warn("[WebSocket] Connection error:", error.message);
    });
  }

  return socket;
}

export function subscribeToOrders(
  onCreated: (order: Order) => void,
  onUpdated: (order: Order) => void
) {
  const s = getSocket();

  const handleCreated = (order: Order) => onCreated(order);
  const handleUpdated = (order: Order) => onUpdated(order);

  s.on("order:created", handleCreated);
  s.on("order:updated", handleUpdated);

  return () => {
    s.off("order:created", handleCreated);
    s.off("order:updated", handleUpdated);
  };
}

export function subscribeToAccountChanges(onChange: (change: { userId: string; status: string }) => void) {
  const s = getSocket();
  s.on("account:changed", onChange);
  return () => {
    s.off("account:changed", onChange);
  };
}

export function subscribeToNotifications(
  onNotification: (notification: AppNotification) => void
) {
  const s = getSocket();

  const handleNotif = (notif: AppNotification) => onNotification(notif);

  s.on("notification:new", handleNotif);

  return () => {
    s.off("notification:new", handleNotif);
  };
}

