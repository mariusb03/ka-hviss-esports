import assert from "node:assert/strict";
import test from "node:test";
import { publishingEligibility } from "../scripts/publishing-quality.mjs";
import { publishingRepository, recorderBranch } from "../scripts/publishing-pull-request.mjs";

function qualityFixture() {
  const head = "a".repeat(40);
  const base = "b".repeat(40);
  const synthetic = "c".repeat(40);
  const repository = { full_name: publishingRepository };
  const pull = { number: 5, head, draft: false };
  const run = {
    id: 9,
    run_attempt: 2,
    head_sha: head,
    status: "completed",
    conclusion: "success",
    repository,
    head_repository: repository,
    head_branch: recorderBranch,
    event: "pull_request",
    display_title: `Quality checks PR 5 ${synthetic}`,
    path: ".github/workflows/quality.yml@refs/pull/5/merge",
    pull_requests: [{ number: 5, head: { ref: recorderBranch, sha: head }, base: { ref: "main" } }],
  };
  const jobs = ["check", "Dependency audit", "Frontend E2E"].map((name) => ({
    name,
    head_sha: head,
    run_id: run.id,
    status: "completed",
    conclusion: "success",
  }));
  const review = { number: 5, head, base, synthetic, run: 9, attempt: 2, approved: true };
  const pulls = {
    qualityRuns: () => ({ workflow_runs: [run] }),
    qualityJobs: (id, attempt) => {
      assert.equal(id, 9);
      assert.equal(attempt, 2);
      return { jobs };
    },
  };
  return {
    run,
    jobs,
    review,
    input: { pull, base, synthetic, pulls, readReview: async () => review, current: () => true },
  };
}

test("quality and explicit review bind the handoff to the exact head, base, synthetic merge and run attempt", async () => {
  const { input, run, review } = qualityFixture();
  assert.equal((await publishingEligibility(input)).eligibility, "ready-for-merge");
  run.head_sha = input.synthetic;
  assert.equal((await publishingEligibility(input)).eligibility, "ready-for-merge");
  input.pull.draft = true;
  assert.equal((await publishingEligibility(input)).eligibility, "draft");
  input.pull.draft = false;
  review.base = "d".repeat(40);
  assert.equal((await publishingEligibility(input)).eligibility, "review-required");
  review.base = input.base;
  assert.equal((await publishingEligibility({ ...input, current: () => false })).eligibility, "ci-pending");
  assert.equal((await publishingEligibility({ ...input, synthetic: "e".repeat(40) })).eligibility, "ci-pending");
});

test("stale or unrelated runs and incomplete, ambiguous or unsuccessful required jobs cannot authorize merge", async () => {
  const { input, run, jobs } = qualityFixture();
  const eligibility = async () => (await publishingEligibility(input)).eligibility;
  const path = run.path;
  run.path = ".github/workflows/similar.yml";
  assert.equal(await eligibility(), "ci-pending");
  run.path = path;
  run.conclusion = "cancelled";
  assert.equal(await eligibility(), "ci-failed");
  run.conclusion = "success";
  jobs[0].status = "in_progress";
  assert.equal(await eligibility(), "ci-pending");
  jobs[0].status = "completed";
  for (const conclusion of ["failure", "cancelled", "skipped"]) {
    jobs[0].conclusion = conclusion;
    assert.equal(await eligibility(), "ci-failed");
  }
  jobs[0].conclusion = "success";
  jobs.push(jobs[0]);
  assert.equal(await eligibility(), "ci-unavailable");
  jobs.splice(2);
  assert.equal(await eligibility(), "ci-unavailable");
  input.pulls.qualityRuns = () => {
    throw new Error("fixture");
  };
  assert.equal(await eligibility(), "ci-unavailable");
});

test("a second current run appearing before handoff invalidates approval for the first", async () => {
  const { input, run } = qualityFixture();
  input.current = () => {
    input.pulls.qualityRuns = () => ({ workflow_runs: [run, { ...run, id: 10, status: "queued" }] });
    return true;
  };
  assert.equal((await publishingEligibility(input)).eligibility, "ci-pending");
});
