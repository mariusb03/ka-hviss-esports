type PlayerOption = { id: string; name: string; image?: string };

export default function MatchPlayerButtons({
  groups,
  selected,
  onSelect,
}: {
  groups: { label: string; options: PlayerOption[] }[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [team, ...others] = groups;
  const rest = others.flatMap((g) => g.options);
  const chosen = rest.find((p) => p.id === selected);
  function buttons({ label, options }: typeof team) {
    return options.length ? (
      <div className="match-review__player-group" role="group" aria-label={label} key={label}>
        <span className="match-review__player-group-label">{label}</span>
        <div className="view-tabs">
          {options.map(({ id, name, image }) => (
            <button key={id} type="button" aria-pressed={selected === id} onClick={() => onSelect(id)}>
              {image && <img src={image} width="22" height="22" alt="" />}
              <span>{name}</span>
            </button>
          ))}
        </div>
      </div>
    ) : null;
  }
  return (
    <div className="match-review__player-buttons">
      {buttons(team)}
      {rest.length > 0 && (
        <details className="other-players" open={!!chosen || !team.options.length}>
          <summary>Other players · {chosen?.name ?? rest.length}</summary>
          {others.map(buttons)}
        </details>
      )}
    </div>
  );
}
