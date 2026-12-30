"use client";

import { useEffect } from "react";
import { captureUtms } from "@/lib/track";

export default function AnalyticsInit() {
  useEffect(() => {
    captureUtms();
  }, []);
  return null;
}
