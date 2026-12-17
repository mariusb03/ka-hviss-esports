export const publishingRepository = "mariusb03/ka-hviss-esports";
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
  return { number: pull.number, head: pull.head.sha, state: pull.state, merged: Boolean(pull.merged_at) };
}

export function publishingPullRequests(run) {
  function api(method, ...args) {
    let response;
    try {
      response = run("gh", ["api", "--hostname", "github.com", "--method", method, path, ...args]);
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

  function ensure(head, existing) {
    let pull = existing;
    if (!pull) {
      try {
        pull = checkedPullRequest(
          api(
            "POST",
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

  return { list, ensure };
}
