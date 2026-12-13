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
  return (
    <div className="match-review__player-buttons">
      {groups
        .filter((group) => group.options.length > 0)
        .map(({ label, options }) => (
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
        ))}
    </div>
  );
}
