"use client";

import dynamic from "next/dynamic";

/**
 * The chart library is about 110 kB, so it loads after the page is on screen instead of holding it up. A box of the
 * same height stands in meanwhile, so nothing jumps.
 */
export const ImpactChart = dynamic(() => import("./impact-chart").then((m) => m.ImpactChart), {
  ssr: false,
  loading: () => <div className="chart-placeholder" style={{ height: 280, marginTop: 8 }} aria-hidden="true" />,
});
