import { select } from "@inquirer/prompts";
import { fail } from "../utils/errors.js";

function toBuildList(build) {
  return Array.isArray(build) ? build : [build];
}

function formatAvailableTargets(builds) {
  return builds.map((item) => item.name ?? item.command).join(", ");
}

export async function resolveBuildTarget(loaded, { target, selectPrompt = select } = {}) {
  const { config } = loaded;
  const builds = toBuildList(config.build);

  let selected;
  if (builds.length === 1) {
    selected = builds[0];
    if (target && selected.name !== target) {
      fail(
        `Build target "${target}" not found. This config defines a single build` +
        (selected.name ? ` named "${selected.name}".` : " without a name; remove --target or add a matching \"name\".")
      );
    }
  } else if (target) {
    selected = builds.find((item) => item.name === target);
    if (!selected) {
      fail(`Unknown build target "${target}". Available targets: ${formatAvailableTargets(builds)}`);
    }
  } else {
    if (selectPrompt === select && !process.stdout.isTTY) {
      fail(
        `Multiple build configurations found but no interactive terminal is available. ` +
        `Re-run with --target <name>. Available targets: ${formatAvailableTargets(builds)}`
      );
    }

    selected = await selectPrompt({
      message: "Multiple build configurations found. Select one to build:",
      choices: builds.map((item) => ({
        name: `${item.name} (${item.command})`,
        value: item
      }))
    });
  }

  return {
    ...loaded,
    config: {
      ...config,
      build: selected
    }
  };
}
