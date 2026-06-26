"use client";

import { useEffect } from "react";
import { doc, onSnapshot, Firestore } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getRedirectUrl } from "@/lib/page-routes";

interface UseRedirectMonitorOptions {
  visitorId: string;
  currentPage: string;
}

export function useRedirectMonitor({
  visitorId,
  currentPage,
}: UseRedirectMonitorOptions) {
  useEffect(() => {
    if (!visitorId || !db) return;

    const unsubscribe = onSnapshot(
      doc(db as Firestore, "pays", visitorId),
      (docSnap) => {
        if (!docSnap.exists()) return;
        const data = docSnap.data();
        const redirectUrl = getRedirectUrl(data.currentPage, currentPage);
        if (redirectUrl) {
          window.location.href = redirectUrl;
        }
      },
      (error) => console.error("[redirect-monitor] Firestore error:", error)
    );

    return () => unsubscribe();
  }, [visitorId, currentPage]);
}
