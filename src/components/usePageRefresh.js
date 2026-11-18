import { useEffect, useRef, useState } from "react";
export function usePageRefresh(refreshNow) {
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState(null);
  const working = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), notice.kind === "error" ? 10000 : 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  async function onRefresh() {
    if (working.current) return;
    working.current = true; setRefreshing(true); setNotice(null);
    try {
      const result = await refreshNow();
      if (alive.current) setNotice(result);
    } catch (error) {
      if (alive.current) setNotice({ kind: "error", message: error.message || "Não foi possível atualizar. Tente novamente." });
    } finally {
      working.current = false;
      if (alive.current) setRefreshing(false);
    }
  }
  return { refreshing, notice, onRefresh };
}
