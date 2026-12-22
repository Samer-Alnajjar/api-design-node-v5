import { z } from 'zod';
import { createInsertSchema } from 'drizzle-zod';
import { users, habits, entries } from '../db/schema.ts';

// WHY THIS FILE LIVES IN src/validation/ (moved from src/middleware/):
// These are Zod schemas (data shapes), not middleware (functions taking req, res, next).
// Keeping them apart means middleware/ only holds request-pipeline code, and every
// request schema can be found in one place.
//
// WHY THE BODY SCHEMAS ARE BUILT FROM THE DRIZZLE TABLES (createInsertSchema):
// Hand-written schemas drift from the database. E.g. habits.name is varchar(100), so a
// 150-char name passed the old z.string().min(1) and only failed later as a DB error (500).
// createInsertSchema copies column types, lengths and nullability from src/db/schema.ts,
// so changing a column there automatically updates the validation here.
// .pick() is still required: it is the allow-list of fields a client may send.
// id, userId, timestamps etc. must never come from the request body.

// ---- Params ----

// All primary keys in src/db/schema.ts are UUIDs. Validating the format here means
// a bad id gets a 400 and never reaches the database.
export const idParamsSchema = z.object({
    id: z.uuid(),
});

// ---- Auth ----

// The second argument adds rules the database can't express (email format, minimum
// lengths) on top of the column rules (varchar(255)).
export const registerSchema = createInsertSchema(users, {
    email: (s) => s.pipe(z.email()),
    username: (s) => s.min(3),
})
    .pick({ email: true, username: true, firstName: true, lastName: true })
    // IMPROVEMENT: the column is now `passwordHash` (it stores the bcrypt hash), so the
    // plain password the user types is added with .extend() rather than taken from the table.
    // Max is 72, not 255: bcrypt silently ignores everything after 72 bytes, so a longer
    // password would give a false sense of security.
    .extend({ password: z.string().min(8).max(72) });

// Login isn't an insert into a table, so it stays hand-written.
export const loginSchema = z.object({
    email: z.email(),
    password: z.string().min(1),
});

// ---- Users ----

// Profile fields a user may change. Password and email changes deserve their own
// endpoints (re-auth, verification), so they are not accepted here.
export const updateUserSchema = createInsertSchema(users, {
    username: (s) => s.min(3),
})
    .pick({ username: true, firstName: true, lastName: true })
    .partial()
    .strict() // unknown fields (e.g. "password", "id") are a 400, not silently ignored
    .refine((body) => Object.keys(body).length > 0, { message: 'At least one field is required' });

// ---- Habits ----

export const createHabitSchema = createInsertSchema(habits, {
    name: (s) => s.min(1), // the column only says "not null"; an empty string is still invalid
}).pick({ name: true });

// Completing a habit creates an entry, which only has an optional note.
export const completeHabitSchema = createInsertSchema(entries, {
    note: (s) => s.max(500), // the column is unbounded text; cap it at the API boundary
}).pick({ note: true });
