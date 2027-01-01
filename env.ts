import { existsSync } from 'node:fs'
import { z } from 'zod'

// APP_STAGE is the single source of truth. NODE_ENV is derived from it.
const STAGE_TO_NODE_ENV = {
  dev: 'development',
  test: 'test',
  production: 'production',
} as const

// 1. Work out the stage BEFORE loading any .env file (the stage picks the file).
//    An explicit APP_STAGE always wins. If it's missing, follow NODE_ENV, so
//    tools that only set NODE_ENV (e.g. Vitest sets NODE_ENV=test) still work.
function inferStage(): string {
  if (process.env.APP_STAGE) return process.env.APP_STAGE
  if (process.env.NODE_ENV === 'test') return 'test'
  if (process.env.NODE_ENV === 'production') return 'production'
  return 'dev'
}
process.env.APP_STAGE = inferStage()

// 2. Load the matching .env file (built into Node, no dotenv/custom-env needed).
//    Production loads nothing: its variables come from the hosting platform.
//    Variables already set in the shell are NOT overwritten by the file.
const ENV_FILES: Record<string, string> = {
  dev: '.env',
  test: '.env.test',
}
const envFile = ENV_FILES[process.env.APP_STAGE]
if (envFile && existsSync(envFile)) {
  process.loadEnvFile(envFile)
}

// 3. Validate. NODE_ENV is not read from input; it's computed from APP_STAGE.
const envSchema = z
  .object({
    APP_STAGE: z.enum(['dev', 'test', 'production']).default('dev'),

    PORT: z.coerce.number().positive().default(3000),
    DATABASE_URL: z.string().startsWith('postgresql://'),
    // Signs access tokens. WHY required, with no default: anyone who knows or guesses it
    // can create a valid token for any user, so a missing or short one must stop the app.
    // The token lifetime is not configurable: see src/auth/accessToken.ts.
    JWT_SECRET: z.string().min(32, 'Must be at least 32 random characters'),
    // Comma-separated list, e.g. "http://localhost:5173,https://app.example.com"
    ALLOWED_ORIGINS: z
      .string()
      .default('')
      .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean)),
  })
  .transform((data) => ({
    ...data,
    NODE_ENV: STAGE_TO_NODE_ENV[data.APP_STAGE],
  }))

export type Env = z.infer<typeof envSchema>

// Old try/catch version, kept for reference:
// let env: Env
//
// try {
//   env = envSchema.parse(process.env)
// } catch (e) {
//   if (e instanceof z.ZodError) {
//     console.log('Invalid env var')
//     console.error(JSON.stringify(z.flattenError(e).fieldErrors, null, 2))
//     process.exit(1)
//   }
//
//   throw e
// }

const result = envSchema.safeParse(process.env)
if (!result.success) {
  console.error('❌ Invalid environment variables:')
  for (const i of result.error.issues) {
    console.error(`  ${i.path.join('.')}: ${i.message}`)
  }
  process.exit(1)
}

export const env: Env = result.data

// 4. Keep process.env.NODE_ENV in sync, because libraries (Express, etc.)
//    read it directly. Warn if someone set a value that contradicts APP_STAGE.
if (process.env.NODE_ENV && process.env.NODE_ENV !== env.NODE_ENV) {
  console.warn(
    `⚠️  NODE_ENV="${process.env.NODE_ENV}" contradicts APP_STAGE="${env.APP_STAGE}". ` +
      `Using NODE_ENV="${env.NODE_ENV}".`,
  )
}
process.env.NODE_ENV = env.NODE_ENV

// 5. Plain booleans: env never changes after startup, so there's nothing to recompute.
export const isProd = env.APP_STAGE === 'production'
export const isDev = env.APP_STAGE === 'dev'
export const isTest = env.APP_STAGE === 'test'

export default env
