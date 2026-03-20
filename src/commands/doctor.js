export async function handleDoctorCommand(options) {
  const { runDoctor } = await import("../services/doctor.js");

  await runDoctor({
    explicitConfigPath: options.config,
    environmentName: options.env
  });
}
