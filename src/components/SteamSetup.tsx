import { useState } from "react";
import { players } from "../data/players";
import { parseMatchShareCode } from "../replay/share-code";
import { recorderPublicKey, setupFileName, steamAuthCode, steamHistoryPage } from "../replay/steam-setup";
import "./SteamSetup.css";

export default function SteamSetup({ invite }: { invite: string | null }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = "Can you send me a new Nupix Steam match history invite?";
  const ready = Boolean(invite && recorderPublicKey.test(invite));

  return (
    <section className="team steam-setup">
      <a className="back-link" href="#teams">
        ← Roster
      </a>
      <h1>Connect Steam match history</h1>
      <p>Help Nupix make replays and highlights for team matches even when the recorder’s owner didn’t play.</p>
      <article className="steam-setup__panel">
        {ready ? (
          <>
            <h2>Set up your account</h2>
            <p>
              Open Steam Support and copy your game authentication code and a match token. Sync starts with that
              match and moves forward. To include an earlier game, use its share code as the starting token. If
              Steam shows no authentication code, create one there.
            </p>
            <a className="surface-button" href={steamHistoryPage} target="_blank" rel="noreferrer">
              Open Steam Support ↗
            </a>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const fields = new FormData(form);
                const player = players.find((item) => item.steamId === fields.get("player"));
                const authCode = String(fields.get("authCode") ?? "").trim();
                const shareCode = parseMatchShareCode(String(fields.get("shareCode") ?? ""));
                setMessage("");
                if (!player || !steamAuthCode.test(authCode) || !shareCode) {
                  setError("Choose your roster name and check both codes against Steam Support.");
                  return;
                }
                setError("");
                setBusy(true);
                try {
                  if (!invite) throw new Error("Missing invite");
                  const keyBytes = Uint8Array.from(
                    atob(invite.replaceAll("-", "+").replaceAll("_", "/")),
                    (char) => char.charCodeAt(0),
                  );
                  const publicKey = await crypto.subtle.importKey(
                    "spki",
                    keyBytes,
                    { name: "RSA-OAEP", hash: "SHA-256" },
                    false,
                    ["encrypt"],
                  );
                  const payload = new TextEncoder().encode(
                    JSON.stringify({ steamId: player.steamId, authCode, shareCode }),
                  );
                  const encrypted = await crypto.subtle.encrypt({ name: "RSA-OAEP" }, publicKey, payload);
                  const encoded = btoa(String.fromCharCode(...new Uint8Array(encrypted)));
                  const file = new Blob([JSON.stringify({ version: 1, encrypted: encoded })], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(file);
                  const download = document.createElement("a");
                  download.href = url;
                  download.download = setupFileName;
                  download.click();
                  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
                  form.reset();
                  setMessage(`Send ${setupFileName} to the recorder owner to finish setup.`);
                } catch {
                  setError(
                    "The file couldn’t be encrypted. Try a current browser or ask the recorder owner for a fresh invite.",
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label htmlFor="sync-player">Your roster name</label>
              <select name="player" id="sync-player" defaultValue="" required>
                <option value="" disabled>
                  Choose a roster member
                </option>
                {players.map((player) => (
                  <option key={player.steamId} value={player.steamId}>
                    {player.name}
                  </option>
                ))}
              </select>
              <label htmlFor="sync-auth">Game authentication code</label>
              <input
                id="sync-auth"
                name="authCode"
                type="password"
                placeholder="XXXX-XXXXX-XXXX"
                maxLength={20}
                autoComplete="off"
                required
              />
              <label htmlFor="sync-match">Starting match token or CS2 share code</label>
              <input
                id="sync-match"
                name="shareCode"
                placeholder="CSGO-…"
                maxLength={180}
                autoComplete="off"
                spellCheck={false}
                required
              />
              <button className="surface-button" type="submit" disabled={busy}>
                {busy ? "Encrypting…" : "Download encrypted setup file"}
              </button>
            </form>
            {error && (
              <p className="steam-setup__error" role="alert">
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
          </>
        ) : (
          <>
            <h2>
              {invite ? "Invite unavailable · ask for a fresh link" : "Get an invite from the recorder owner"}
            </h2>
            <input
              aria-label="Invite request to copy"
              readOnly
              onFocus={(e) => e.target.select()}
              value={request}
            />
            <button
              className="surface-button"
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(request);
                  setMessage("Request copied. Send it privately to the recorder owner.");
                } catch {
                  setMessage("Select and copy the request above.");
                }
              }}
            >
              Copy invite request
            </button>
            <p role="status">{message}</p>
            <details>
              <summary>For the recorder owner</summary>
              <p>
                On the recorder PC, run <code>node scripts/manage-steam-teammates.mjs invite</code> from the
                project folder. Send the invite privately. Import the returned encrypted file on that same PC.
              </p>
            </details>
            <a className="surface-button" href="#hub?tab=replays">
              Replay desk →
            </a>
            <p>The invite lets your browser encrypt your setup file for the recorder’s Windows account.</p>
          </>
        )}
      </article>
      <p className="steam-setup__privacy">
        Only the recorder owner needs a Steam Web API key. Never share it. The codes stay in your browser until
        encrypted. Send only the setup file to the recorder owner. You can revoke match-history access in Steam
        Support.
      </p>
    </section>
  );
}
