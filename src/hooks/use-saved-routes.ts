import { useState, useEffect } from "react";
import { SavedRoute } from "@/types/route";

const STORAGE_KEY = "routemaster_saved_routes";

function getInitialRoutes(): SavedRoute[] {
  if (typeof window !== "undefined") {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        return Array.isArray(parsed) ? parsed : [];
      } catch (e) {
        console.error("Failed to parse saved routes from localStorage:", e);
        return [];
      }
    }
  }
  return [];
}

export function useSavedRoutes() {
  const [savedRoutes, setSavedRoutes] = useState<SavedRoute[]>(getInitialRoutes);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedRoutes));
    } catch (error) {
      console.error("Failed to save routes to localStorage:", error);
    }
  }, [savedRoutes]);

  const addSavedRoute = (route: Omit<SavedRoute, "id" | "createdAt">) => {
    const newRoute: SavedRoute = {
      ...route,
      id: `route-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    setSavedRoutes((prev) => [newRoute, ...prev]);
  };

  const removeSavedRoute = (id: string) => {
    setSavedRoutes((prev) => prev.filter((route) => route.id !== id));
  };

  return {
    savedRoutes,
    addSavedRoute,
    removeSavedRoute,
  };
}