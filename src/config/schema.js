import { z } from "zod";

const environmentSchema = z.object({
  enable: z.boolean().optional().default(true),
  host: z.string().min(1).optional(),
  port: z.number().int().positive().optional().default(22),
  username: z.string().min(1).optional(),
  password: z.string().min(1).optional(),
  privateKey: z.string().min(1).optional(),
  passphrase: z.string().min(1).optional(),
  remotePath: z.string().min(1).optional(),
  beforeUpload: z.array(z.string()).optional().default([]),
  afterUpload: z.array(z.string()).optional().default([])
});

const buildSchema = z.object({
  command: z.string().min(1),
  output: z.string().min(1)
});

const deploySchema = z.object({
  strategy: z.enum(["upload"]).optional().default("upload"),
  uploadMode: z.enum(["archive", "direct"]).optional().default("archive"),
  cleanRemoteBeforeUpload: z.boolean().optional().default(false),
  gitVersionInfo: z.object({
    enabled: z.boolean().optional().default(true),
    filename: z.string().min(1).optional().default("._gitVersionInfo")
  }).optional().default({})
});

export const configSchema = z.object({
  version: z.number().int().positive().optional().default(1),
  project: z.string().min(1),
  build: buildSchema,
  deploy: deploySchema.optional().default({}),
  environments: z.record(z.string().min(1), environmentSchema)
});

export function validateConfig(input) {
  return configSchema.parse(input);
}
