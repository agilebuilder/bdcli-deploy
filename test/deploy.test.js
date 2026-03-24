import test from "node:test";
import assert from "node:assert/strict";
import { resolveDeployEnvironmentNames } from "../src/services/deploy.js";

test("resolveDeployEnvironmentNames returns explicit environment unchanged", () => {
  const result = resolveDeployEnvironmentNames(
    {
      environments: {
        staging: { enable: true },
        production: { enable: true }
      }
    },
    "production"
  );

  assert.deepEqual(result, ["production"]);
});

test("resolveDeployEnvironmentNames keeps enabled environments in config order", () => {
  const result = resolveDeployEnvironmentNames({
    environments: {
      staging: { enable: true },
      production: { enable: true },
      preview: { enable: true }
    }
  });

  assert.deepEqual(result, {
    enabledEnvironmentNames: ["staging", "production", "preview"],
    disabledEnvironmentNames: []
  });
});

test("resolveDeployEnvironmentNames excludes disabled environments and reports them", () => {
  const result = resolveDeployEnvironmentNames({
    environments: {
      staging: { enable: true },
      production: { enable: false },
      disasterRecovery: { enable: true },
      preview: { enable: false }
    }
  });

  assert.deepEqual(result, {
    enabledEnvironmentNames: ["staging", "disasterRecovery"],
    disabledEnvironmentNames: ["production", "preview"]
  });
});
