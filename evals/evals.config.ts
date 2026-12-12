import { rmSync } from 'node:fs'
import { join } from 'node:path'
import { defineEvalConfig } from 'eve/evals'

export default defineEvalConfig({
  // One at a time, because all evals share one book and Groq has a tokens per minute limit
  maxConcurrency: 1,
  timeoutMs: 180_000,
  // Keep eval data away from Suresh's real book. The agent server starts after this and inherits the variable.
  setup() {
    const folder = join(process.cwd(), '.eve', 'eval-data')
    rmSync(folder, { recursive: true, force: true })
    process.env.PULSE_DATA_DIR = folder
  },
})
