---
'@opensaas/stack-ui': minor
---

The admin no longer shows a value the session may not read as if it were empty (#2887).

In an edit form the field says "You can't view this value". When the session may write it, a **Replace** button opens the control, and a save that leaves it alone keeps the stored value. In list views and relationship tables a denied cell reads "Hidden" instead of "-".

`serializeItemForForm` now sends `{ hiddenFromSession: true }` for such a value on an `'update'`, where it used to leave the key out. `ItemEditForm` handles it. If you read the result yourself, check with `isHiddenValue`:

```typescript
import { isHiddenValue, serializeItemForForm } from '@opensaas/stack-ui/server'

const values = await serializeItemForForm(context, 'Post', id)
const canSeeNotes = values !== null && !isHiddenValue(values.notes)
```
