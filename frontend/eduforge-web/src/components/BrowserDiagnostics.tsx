"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { api } from "../lib/api";

const pages = new Set(["materials", "library", "tests", "groups", "sessions", "assignments", "profile", "admin", "experiments", "join", "enroll", "shared", "tasks", "reset"]);
export function BrowserDiagnostics() {
  const pathname = usePathname();
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_DIAGNOSTICS !== "true") return;
    const first = pathname.split("/")[1];
    const page = !first ? "home" : pages.has(first) ? first : "other";
    const send = (kind: string) => {
      // No text, form values, URLs with tokens, error messages or stack traces.
      void fetch(`${api}/api/diagnostics/browser`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, page }), keepalive: true }).catch(() => {});
    };
    send("navigation");
    const click = (event: MouseEvent) => { if (event.target instanceof Element && event.target.closest("button")) send("button_click"); };
    const submit = () => send("form_submit");
    const error = () => send("javascript_error");
    const rejection = () => send("unhandled_rejection");
    const offline = () => send("offline");
    const online = () => send("online");
    document.addEventListener("click", click, true);
    document.addEventListener("submit", submit, true);
    window.addEventListener("error", error);
    window.addEventListener("unhandledrejection", rejection);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      document.removeEventListener("click", click, true); document.removeEventListener("submit", submit, true);
      window.removeEventListener("error", error); window.removeEventListener("unhandledrejection", rejection);
      window.removeEventListener("offline", offline); window.removeEventListener("online", online);
    };
  }, [pathname]);
  return null;
}
