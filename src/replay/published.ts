import type { Review } from "./review";

const reports = import.meta.glob<Review>("./published/*.json", { import: "default" });

export function publishedReview(id: string): (() => Promise<Review>) | undefined {
  return reports[`./published/${id}.json`];
}
