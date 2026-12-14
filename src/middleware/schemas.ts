import { z } from 'zod';

// All primary keys in src/db/schema.ts are UUIDs. Validating the format here means
// a bad id gets a 400 and never reaches the database.
export const idParamsSchema = z.object({
    id: z.uuid(),
});
