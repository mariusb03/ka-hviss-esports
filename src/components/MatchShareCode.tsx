import { useId, useState } from "react";
import { parseMatchShareCode } from "../replay/share-code";
import "./MatchShareCode.css";

export default function MatchShareCode({ matchId, matchLabel }: { matchId: string; matchLabel: string }) {
  const inputId = useId();
  const [code, setCode] = useState("");
  const [result, setResult] = useState<"invalid" | "sent">();
  return (
    <details className="match-share-code">
      <summary aria-label={`Use CS2 share code for ${matchLabel}`}>Use CS2 share code</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const shareCode = parseMatchShareCode(code);
          if (!shareCode) {
            setResult("invalid");
            event.currentTarget.querySelector("input")?.focus();
            return;
          }
          setResult("sent");
          window.location.assign(`nupix-record-match://${matchId}/${shareCode}`);
        }}
      >
        <p>
          Automatic sync needs a connected teammate who played this game. It checks from their starting token
          forward while Steam is open and CS2 is closed. For earlier matches, paste the exact code here.{" "}
          <a href="#steam-setup">Connect a teammate</a>
        </p>
        <label htmlFor={inputId}>Teammate’s CS2 match share code</label>
        <input
          id={inputId}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setResult(undefined);
          }}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={180}
          aria-invalid={result === "invalid"}
          aria-describedby={`${inputId}-hint`}
          placeholder="CSGO-…"
          required
        />
        <p id={`${inputId}-hint`}>On your Windows recorder PC, paste a match code or Steam share link.</p>
        <button type="submit" className="surface-button">
          Download and record
        </button>
        {result === "invalid" && (
          <p className="match-share-code__error" role="alert">
            Enter a valid CS2 match share code.
          </p>
        )}
        {result === "sent" && (
          <p role="status">
            Allow your browser to open Nupix, then check <a href="nupix-recorder-status://open">Recorder status</a>
            .
          </p>
        )}
      </form>
    </details>
  );
}
