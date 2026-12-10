import type { Review } from "./review";

const reports = import.meta.glob<Review>("./published/*.json", { import: "default" });

export function publishedReview(id: string) {
  return reports[`./published/${id}.json`];
}
