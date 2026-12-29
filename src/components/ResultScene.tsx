// Keep the actual score in the document throughout the reveal, including unknown results.
export function FinalScore({ score }: { score: string }) {
  const sides = score.split("–");
  if (sides.length !== 2) return <>{score}</>;
  return (
    <span className="final-score">
      <span>{sides[0]}</span>–<span>{sides[1]}</span>
    </span>
  );
}

export function ArenaLights() {
  return (
    <div className="arena-lights" aria-hidden="true">
      <i />
      <i />
      <i />
      <svg viewBox="0 0 600 300" preserveAspectRatio="none">
        {Array.from({ length: 24 }, (_, i) => {
          const x = 220 + ((i * 83) % 390),
            y = 15 + ((i * 57) % 270);
          return (
            <path
              key={i}
              d={`M${x} ${y}l${(i % 5) + 2} -${((i % 5) + 2) * 1.7}`}
              style={{ animationDelay: (i % 8) * 80 + "ms" }}
            />
          );
        })}
      </svg>
    </div>
  );
}
