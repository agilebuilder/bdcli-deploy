export async function handleBuildCommand(options) {
  const { runBuildCommand, packBuildOutput } = await import("../services/build.js");
  const { resolveBuildTarget } = await import("../services/resolve-build.js");
  const { loadResolvedConfig } = await import("../config/load-config.js");

  const loaded = await loadResolvedConfig({ explicitConfigPath: options.config });
  const resolved = await resolveBuildTarget(loaded, { target: options.target });
  const verbose = Boolean(options.verbose);

  await runBuildCommand(resolved, { verbose });

  if (options.pack === false) {
    return;
  }

  await packBuildOutput(resolved, { verbose, name: options.packName });
}
