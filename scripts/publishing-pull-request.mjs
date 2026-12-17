export const publishingRepository = "mariusb03/ka-hviss-esports";
export const publishingRepositoryId = 1366718211;
export const recorderBranch = "recorder/publish";
const path = `repos/${publishingRepository}/pulls`;

function checkedPullRequest(pull) {
  if (
    !Number.isSafeInteger(pull?.number) ||
    pull.number < 1 ||
    !["open", "closed"].includes(pull.state) ||
    pull.head?.repo?.full_name !== publishingRepository ||
    pull.head.ref !== recorderBranch ||
    !/^[a-f0-9]{40}$/.test(pull.head.sha) ||
    pull.base?.repo?.full_name !== publishingRepository ||
    pull.base.ref !== "main"
  )
    throw new Error("GitHub returned an unexpected recorder pull request. Review the publishing branch.");
  return {
    number: pull.number,
    head: pull.head.sha,
    base: pull.base.sha,
    state: pull.state,
    draft: pull.draft,
    author: pull.user?.id,
    nodeId: pull.node_id,
    mergeable: pull.mergeable,
    merged: typeof pull.merged_at === "string" && Number.isFinite(Date.parse(pull.merged_at)),
    confirmedMerge: pull.merged === true,
    merge: pull.merge_commit_sha,
  };
}

export function publishingPullRequests(run) {
  function api(method, endpoint, ...args) {
    let response;
    try {
      response = run("gh", ["api", "--hostname", "github.com", "--method", method, endpoint, ...args]);
    } catch (error) {
      if (error.code === "ENOENT")
        throw new Error(
          "Recorder pull-request mode requires GitHub CLI (gh) on the Windows task account's PATH.",
          {
            cause: error,
          },
        );
      throw new Error("GitHub pull request operation failed. Check the recorder account's GitHub CLI access.", {
        cause: error,
      });
    }
    try {
      return JSON.parse(response);
    } catch {
      throw new Error("GitHub returned unreadable pull request data.");
    }
  }

  function list() {
    const pages = api(
      "GET",
      path,
      "--paginate",
      "--slurp",
      "-f",
      "state=all",
      "-f",
      `head=${publishingRepository.split("/")[0]}:${recorderBranch}`,
      "-f",
      "base=main",
    );
    if (!Array.isArray(pages) || !pages.every(Array.isArray))
      throw new Error("GitHub returned an invalid recorder pull request list.");
    const requests = pages.flat().map(checkedPullRequest);
    const open = requests.filter((pull) => pull.state === "open");
    if (open.length > 1) throw new Error("Multiple open recorder pull requests require review.");
    return { open: open[0], closed: requests.filter((pull) => pull.state === "closed") };
  }

  function detail(number) {
    const pull = checkedPullRequest(api("GET", `${path}/${number}`));
    if (pull.number !== number) throw new Error("GitHub returned another pull request.");
    return pull;
  }

  function qualityRuns() {
    return api(
      "GET",
      `repos/${publishingRepository}/actions/workflows/quality.yml/runs`,
      "-f",
      "event=pull_request",
      "-f",
      `branch=${recorderBranch}`,
      "-f",
      "per_page=50",
    );
  }

  function qualityJobs(run, attempt) {
    return api("GET", `repos/${publishingRepository}/actions/runs/${run}/attempts/${attempt}/jobs?per_page=100`);
  }

  const repo = `repos/${publishingRepository}`;
  const read = (suffix) => api("GET", `${repo}/${suffix}`);
  function reviewState(number) {
    const { data, errors } = api(
      "POST",
      "graphql",
      "-f",
      'query=query($number:Int!){repository(owner:"mariusb03",name:"ka-hviss-esports"){pullRequest(number:$number){id headRefOid baseRefOid isDraft reviewDecision mergeStateStatus}}}',
      "-F",
      `number=${number}`,
    );
    return errors === undefined ? data?.repository?.pullRequest : undefined;
  }

  function markReady(nodeId) {
    const { data, errors } = api(
      "POST",
      "graphql",
      "-f",
      "query=mutation($id:ID!){markPullRequestReadyForReview(input:{pullRequestId:$id}){pullRequest{id isDraft}}}",
      "-f",
      `id=${nodeId}`,
    );
    const ready = data?.markPullRequestReadyForReview?.pullRequest;
    if (errors !== undefined || ready?.id !== nodeId || ready.isDraft !== false)
      throw new Error("GitHub did not confirm the recorder draft transition. Review the PR before retrying.");
  }

  function squash(number, head) {
    return api("PUT", `${path}/${number}/merge`, "-f", `sha=${head}`, "-f", "merge_method=squash");
  }

  function ensure(head, existing) {
    let pull = existing;
    if (!pull) {
      try {
        pull = checkedPullRequest(
          api(
            "POST",
            path,
            "-f",
            `head=${recorderBranch}`,
            "-f",
            "base=main",
            "-f",
            "title=Publish generated Nupix recorder assets",
            "-f",
            "body=Generated match archives, replays, and highlights from the Nupix recorder.",
            "-F",
            "draft=true",
          ),
        );
      } catch {
        // The create may have succeeded before the CLI lost its response.
        pull = list().open;
        if (!pull)
          throw new Error(
            "Recorder branch was pushed but its pull request could not be created. Retry to resume.",
          );
      }
    }
    if (pull.state !== "open" || pull.head !== head)
      throw new Error("The recorder pull request head changed. Review the publishing branch before retrying.");
    return {
      state: "pull-request",
      number: pull.number,
      head,
      message: `Recorder pull request #${pull.number} is open. Generated assets are awaiting review and deployment.`,
    };
  }

  return {
    list,
    ensure,
    detail,
    qualityRuns,
    qualityJobs,
    reviewState,
    markReady,
    squash,
    account: () => api("GET", "user"),
    repository: () => api("GET", repo),
    rules: () => read("rules/branches/main?per_page=100"),
    ruleset: (id) => read(`rulesets/${id}`),
    checks: (synthetic, app) => read(`commits/${synthetic}/check-runs?app_id=${app}&filter=all&per_page=100`),
    artifacts: (run) => read(`actions/runs/${run}/artifacts?name=quality-reports&per_page=100`),
  };
}
