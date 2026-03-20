export async function handleInitCommand(options) {
  const { initializeConfigFiles } = await import("../services/init.js");

  await initializeConfigFiles({
    force: Boolean(options.force),
    withLocal: Boolean(options.withLocal)
  });
}
