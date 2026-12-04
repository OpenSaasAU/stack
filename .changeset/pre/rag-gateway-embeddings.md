---
'@opensaas/stack-rag': minor
---

Add a Vercel AI Gateway embedding provider

```typescript
import { ragPlugin, gatewayEmbeddings } from '@opensaas/stack-rag'

ragPlugin({ provider: gatewayEmbeddings({ model: 'openai/text-embedding-3-small' }) })
```

Embeds through the AI SDK (`ai`, an optional peer dependency). Auth is the AI SDK's own: the Vercel OIDC token on Vercel, `AI_GATEWAY_API_KEY` elsewhere. Dimensions are known for the common OpenAI models; any other model needs `dimensions`.
