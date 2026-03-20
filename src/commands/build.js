export async function handleBuildCommand(options) {
  const { runBuildCommand } = await import("../services/build.js");
  const { loadResolvedConfig } = await import("../config/load-config.js");

  const loaded = await loadResolvedConfig({ explicitConfigPath: options.config });
  await runBuildCommand(loaded, { verbose: Boolean(options.verbose) });
}
