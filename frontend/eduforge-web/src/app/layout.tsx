import type { Metadata } from "next";
import "./globals.css";
import { BrowserDiagnostics } from "../components/BrowserDiagnostics";
export const metadata: Metadata = { title: "EduForge AI — Обучение и тестирование", description: "Рабочее пространство преподавателя" };
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ru"><body><BrowserDiagnostics />{children}</body></html>;
}
