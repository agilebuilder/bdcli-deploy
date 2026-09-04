import { createRequire } from "node:module";
import { cac } from "cac";
import { handleBuildCommand } from "./commands/build.js";
import { handleDeployCommand } from "./commands/deploy.js";
import { handleDoctorCommand } from "./commands/doctor.js";
import { handleInitCommand } from "./commands/init.js";

export function run() {
  const cli = cac("bdcli");
  const { version } = createRequire(import.meta.url)("../package.json");

  cli
    .command("init", "Generate deployment config skeleton in the current project")
    .option("--force", "Overwrite existing files")
    .option("--with-local", "Generate .deploy.local.json as well")
    .action(handleInitCommand);

  cli
    .command("build", "Run the configured build command")
    .option("--config <path>", "Use a specific config file")
    .option("--target <name>", "Select a named build configuration without prompting")
    .option("--no-pack", "Skip packing the build output into a zip archive")
    .option("--pack-name <name>", "Override the pack archive file name (default: <project>[-<target>].zip)")
    .option("--verbose", "Print more logs")
    .action(handleBuildCommand);

  cli
    .command("doctor", "Validate config and connectivity prerequisites")
    .option("--config <path>", "Use a specific config file")
    .option("--env <name>", "Inspect one environment only")
    .action(handleDoctorCommand);

  cli
    .command("deploy [environment]", "Build and deploy the current project")
    .option("--config <path>", "Use a specific config file")
    .option("--target <name>", "Select a named build configuration without prompting")
    .option("--dry-run", "Print planned actions without executing them")
    .option("--skip-build", "Skip the local build step")
    .option("--skip-upload", "Skip artifact upload and only run remote commands")
    .option("--verbose", "Print more logs")
    .action(handleDeployCommand);

  cli.help();
  cli.version(version);
  cli.parse(process.argv, { run: false });

  const argv = process.argv.slice(2);

  if (argv.length === 0) {
    cli.outputHelp();
    return;
  }

  if (!cli.matchedCommand && !cli.options.help && !cli.options.version) {
    console.error(`Unknown command: ${argv[0]}`);
    cli.outputHelp();
    process.exitCode = 1;
    return;
  }

  Promise.resolve(cli.runMatchedCommand()).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
