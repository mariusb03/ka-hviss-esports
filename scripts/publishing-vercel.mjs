import { commitId, productionSite } from "./publishing-recovery.mjs";

const alias = new URL(productionSite).hostname;
// Stable GitHub repository ID for mariusb03/ka-hviss-esports.
const repositoryId = 1366718211;

export function vercelProductionLookup(env, fetcher = fetch) {
  const project = env.KA_HVISS_VERCEL_PROJECT_ID;
  const token = env.KA_HVISS_VERCEL_TOKEN;
  const team = env.KA_HVISS_VERCEL_TEAM_ID;
  if (
    !/^prj_[a-zA-Z0-9]+$/.test(project ?? "") ||
    !token ||
    /\s/.test(token) ||
    (team !== undefined && !/^team_[a-zA-Z0-9]+$/.test(team))
  )
    return undefined;

  return async (signal = AbortSignal.timeout(5000)) => {
    async function get(path, query) {
      const url = new URL(path, "https://api.vercel.com");
      url.search = new URLSearchParams(query);
      if (team) url.searchParams.set("teamId", team);
      const response = await fetcher(url, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        cache: "no-store",
        signal,
      });
      if (response.status === 200) return response.json();
    }
    try {
      const assigned = await get(`/v4/aliases/${alias}`, { projectId: project });
      if (
        assigned?.alias !== alias ||
        assigned.projectId !== project ||
        assigned.deletedAt != null ||
        assigned.redirect != null ||
        assigned.microfrontends != null ||
        typeof assigned.deploymentId !== "string" ||
        !/^dpl_[a-zA-Z0-9]+$/.test(assigned.deploymentId) ||
        (assigned.deployment != null && assigned.deployment.id !== assigned.deploymentId)
      )
        return undefined;
      const deployment = await get(`/v13/deployments/${assigned.deploymentId}`, { withGitRepoInfo: "true" });
      const source = deployment?.gitSource;
      if (
        deployment?.id !== assigned.deploymentId ||
        deployment.projectId !== project ||
        deployment.target !== "production" ||
        deployment.readyState !== "READY" ||
        deployment.aliasAssigned !== true ||
        deployment.aliasError != null ||
        deployment.deletedAt != null ||
        deployment.softDeletedByRetention === true ||
        (deployment.readySubstate !== undefined && deployment.readySubstate !== "PROMOTED") ||
        source?.type !== "github" ||
        source.ref !== "main" ||
        (source.repoId !== repositoryId && source.repoId !== String(repositoryId)) ||
        !commitId(source.sha)
      )
        return undefined;
      return { id: deployment.id, revision: source.sha };
    } catch {
      // Network failures, permission errors and malformed bodies leave the batch pending.
    }
  };
}
