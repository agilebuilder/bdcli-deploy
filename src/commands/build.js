export async function handleBuildCommand(options) {
  const { runBuildCommand } = await import("../services/build.js");
  const { resolveBuildTarget } = await import("../services/resolve-build.js");
  const { loadResolvedConfig } = await import("../config/load-config.js");

  const loaded = await loadResolvedConfig({ explicitConfigPath: options.config });
  const resolved = await resolveBuildTarget(loaded, { target: options.target });
  await runBuildCommand(resolved, { verbose: Boolean(options.verbose) });
}
