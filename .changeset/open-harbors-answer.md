---
'@opensaas/stack-core': minor
---

Add opt-in CORS to `createProcedureHandler`

A page on another origin can now call procedures with the typed client. Pass `cors: true` and list the page's origin in `allowedOrigins`, mount the handler for `OPTIONS` as well as `POST`, and give the client the host's absolute URL with `credentials: 'include'`:

```typescript
export const handleProcedureRequest = createProcedureHandler({
  procedures,
  getContext,
  getSession: (request) => getSessionFromHeaders(request.headers),
  allowedOrigins: ['https://app.example.com'],
  cors: true,
})

// app/api/procedures/[name]/route.ts
export const POST = handleProcedureRequest
export const OPTIONS = handleProcedureRequest

// on https://app.example.com
const call = createProcedureClient<typeof procedures>({
  baseUrl: 'https://api.example.com/api/procedures',
  credentials: 'include',
})
```

With `cors: true`, a preflight from a listed origin for a procedure exposed to `'web'` is answered 204 with `Access-Control-Allow-Methods: POST` and `Access-Control-Allow-Headers: content-type`, and every answer to a listed origin carries `Access-Control-Allow-Origin`, `Access-Control-Allow-Credentials: true` and `Vary: Origin`. Any other origin, or none, is answered exactly as before, and unknown or unexposed names stay 404. `cors` is off by default, and with it off the host behaves as it did.
