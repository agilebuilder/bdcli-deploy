export async function handleDeployCommand(environment, options) {
  const { deployProject } = await import("../services/deploy.js");

  await deployProject(environment, {
    explicitConfigPath: options.config,
    target: options.target,
    dryRun: Boolean(options.dryRun),
    skipBuild: Boolean(options.skipBuild),
    skipUpload: Boolean(options.skipUpload),
    verbose: Boolean(options.verbose)
  });
}
