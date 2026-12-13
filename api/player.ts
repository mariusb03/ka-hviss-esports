import type {
  VercelRequest,
  VercelResponse,
} from "@vercel/node";

import { playerIds } from "../shared/players.ts";

const LEETIFY_BASE_URL =
  "https://api-public.cs-prod.leetify.com";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
) {
  try {
    const steamId =
      typeof req.query.steamId === "string"
        ? req.query.steamId
        : "";

    if (
      !steamId ||
      !playerIds.has(steamId)
    ) {
      return res.status(400).json({
        error: "Invalid player",
      });
    }

    const apiKey =
      process.env.LEETIFY_API_KEY;

    if (!apiKey) {
      return res.status(500).json({
        error: "LEETIFY_API_KEY is missing",
      });
    }

    const headers = {
      Authorization: `Bearer ${apiKey}`,
    };

    const [
      profileResponse,
      matchesResponse,
    ] = await Promise.all([
      fetch(
        `${LEETIFY_BASE_URL}/v3/profile?steam64_id=${steamId}`,
        {
          headers,
        },
      ),

      fetch(
        `${LEETIFY_BASE_URL}/v3/profile/matches?steam64_id=${steamId}`,
        {
          headers,
        },
      ),
    ]);

    if (!profileResponse.ok) {
      const retryAfter = profileResponse.headers.get("Retry-After");
      if (retryAfter) res.setHeader("Retry-After", retryAfter);
      return res
        .status(profileResponse.status)
        .json({
          error:
            "Could not load player profile",
        });
    }

    if (!matchesResponse.ok) {
      const retryAfter = matchesResponse.headers.get("Retry-After");
      if (retryAfter) res.setHeader("Retry-After", retryAfter);
      return res
        .status(matchesResponse.status)
        .json({
          error:
            "Could not load player matches",
        });
    }

    const profile =
      await profileResponse.json();

    const matches =
      await matchesResponse.json();

    res.setHeader("Vercel-CDN-Cache-Control", "s-maxage=180, stale-while-revalidate=60");
    return res.status(200).json({
      profile,
      matches,
    });
  } catch (error) {
    console.error(error);

    return res.status(500).json({
      error: "Something went wrong",
    });
  }
}
