"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";

type Activity = "work" | "build" | "trade" | "gather" | "craft" | "social" | "use";
const activityView: Record<Activity, { icon: string; label: string }> = {
  work: { icon: "🧑‍🔧", label: "Sedang bekerja" },
  build: { icon: "🛠️", label: "Sedang membangun" },
  trade: { icon: "🪙", label: "Memproses transaksi" },
  gather: { icon: "🪵", label: "Mengumpulkan bahan" },
  craft: { icon: "⚒️", label: "Merakit barang" },
  social: { icon: "💌", label: "Menghubungi warga" },
  use: { icon: "🎒", label: "Menggunakan barang" },
};

export function ActionForm({ action, children, button, activity }: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  children: React.ReactNode;
  button: string;
  activity?: Activity;
}) {
  const runAction = async (state: FormState, form: FormData) => {
    const startedAt = Date.now();
    const result = await action(state, form);
    if (activity) await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, 850 - (Date.now() - startedAt))));
    return result;
  };
  const [state, submit, pending] = useActionState<FormState, FormData>(runAction, {});
  const view = activity ? activityView[activity] : null;
  return <form action={submit} className={`action-form${activity ? " action-form-game" : ""}`}>
    {children}
    <button className="btn" disabled={pending}>{pending ? (activity ? "Berlangsung…" : "Memproses…") : button}</button>
    {pending && view && <span className={`action-activity action-activity-${activity}`} role="status" aria-live="polite"><i>{view.icon}</i><span><b>{view.label}</b><small>Aktivitas warga sedang berlangsung</small></span><em /></span>}
    {state.error && <p className="error" role="alert">{state.error}</p>}
    {state.success && <p className="success" role="status">{state.success}</p>}
  </form>;
}
