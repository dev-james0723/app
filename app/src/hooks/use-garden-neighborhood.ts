"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { GardenCommandError, gardenNeighborhoodRepository as repository } from "@/lib/repositories/garden-neighborhood";
import { GARDEN_NEIGHBORHOOD_EVENT, type GardenNeighborhood } from "@/lib/garden/neighborhood";

type Pending = { id: string; action: string; value: Record<string, unknown> };
export function useGardenNeighborhood(userId: string, enabled = true) {
  const [data, setData] = useState<GardenNeighborhood | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const owner = useRef(userId), mounted = useRef(true), request = useRef(0), locked = useRef(false);

  const pendingKey = `mblos:garden-command:v1:${userId}`;
  const refresh = useCallback(async () => {
    if (!enabled) return;
    const sequence = ++request.current;
    try {
      const next = await repository.read(userId);
      if (mounted.current && owner.current === userId && sequence === request.current && !locked.current) { setData(next); setError(null); }
    } catch (e) {
      if (mounted.current && owner.current === userId && sequence === request.current) setError(e instanceof Error ? e.message : "Unable to open your Garden neighbourhood.");
    } finally { if (mounted.current && owner.current === userId) setLoading(false); }
  }, [userId, enabled]);
  useEffect(() => {
    mounted.current = true; owner.current = userId; const sequenceRef = request;
    if (!enabled) return () => { mounted.current = false; };
    // Reset account-scoped external data before hydrating this account.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setData(null); setLoading(true); locked.current = false;
    try { const saved = JSON.parse(sessionStorage.getItem(pendingKey) ?? "null") as Pending | null; setPending(saved && typeof saved.id === "string" && typeof saved.action === "string" && saved.value ? saved : null); } catch { setPending(null); }
    void refresh();
    const update = () => { if (!document.hidden && !locked.current) void refresh(); };
    const timer = setInterval(update, 15_000);
    window.addEventListener(GARDEN_NEIGHBORHOOD_EVENT, update);
    document.addEventListener("visibilitychange", update);
    return () => { mounted.current = false; sequenceRef.current++; clearInterval(timer); window.removeEventListener(GARDEN_NEIGHBORHOOD_EVENT, update); document.removeEventListener("visibilitychange", update); };
  }, [userId, refresh, pendingKey, enabled]);
  const execute = useCallback(async (job: Pending) => {
    if (locked.current) return null;
    locked.current = true; request.current++; setBusy(true); setError(null); setPending(job);
    try { sessionStorage.setItem(pendingKey, JSON.stringify(job)); } catch { /* In-memory retry remains available. */ }
    try {
      const result = await repository.command(userId, job.action, job.id, job.value);
      if (!mounted.current || owner.current !== userId) return null;
      setData(result.save); setPending(null);
      try { sessionStorage.removeItem(pendingKey); } catch {}
      return result;
    } catch (e) {
      if (e instanceof GardenCommandError && e.definitive && mounted.current && owner.current === userId) { setPending(null); try { sessionStorage.removeItem(pendingKey); } catch {} }
      if (mounted.current && owner.current === userId) setError(e instanceof Error ? e.message : "Unable to save. Retry the same request.");
      return null;
    } finally { locked.current = false; if (mounted.current && owner.current === userId) setBusy(false); }
  }, [userId, pendingKey]);
  const command = useCallback((action: string, value: Record<string, unknown>) => pending ? Promise.resolve(null) : execute({ id: crypto.randomUUID(), action, value: { ...value, revision: data?.estate.revision } }), [data?.estate.revision, execute, pending]);
  return { data, loading, error, busy, pending, refresh, command, retry: () => pending ? execute(pending) : Promise.resolve(null), dismissError: () => { setError(null); void refresh(); } };
}
