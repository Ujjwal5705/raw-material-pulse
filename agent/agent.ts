import { groq } from '@ai-sdk/groq'
import { defineAgent } from 'eve'

export default defineAgent({
  model: groq('openai/gpt-oss-120b'),
  modelContextWindowTokens: 131_072,
  reasoning: 'medium',
  // No shell, file or web tools. Suresh's agent only needs the four tools in agent/tools.
  defaultTools: false,
})
