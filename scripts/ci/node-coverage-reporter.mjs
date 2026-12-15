// A second reporter on the same Node test run. TAP keeps the human-readable artifact.
export default async function* coverageEvents(events) {
  for await (const { type, data } of events) {
    if (type === "test:coverage") {
      const { workingDirectory, files } = data.summary;
      yield JSON.stringify({
        type,
        workingDirectory,
        files: files.map(
          ({
            path,
            totalLineCount,
            coveredLineCount,
            totalBranchCount,
            coveredBranchCount,
            totalFunctionCount,
            coveredFunctionCount,
          }) => ({
            path,
            totalLineCount,
            coveredLineCount,
            totalBranchCount,
            coveredBranchCount,
            totalFunctionCount,
            coveredFunctionCount,
          }),
        ),
      }) + "\n";
    }
    if (type === "test:summary" && data.file === undefined)
      yield JSON.stringify({ type, counts: data.counts }) + "\n";
  }
}
