import { z } from 'zod';
import { createInsertSchema } from 'drizzle-zod';
import { users, habits, entries } from '../db/schema.ts';
import {
    isAcceptableLength, isBlockedPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH,
} from '../auth/passwords.ts';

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

// WHY one shared rule: sign-up saves the email and login looks it up. If the two cleaned it
// differently, people couldn't sign in to their own account.
// WHY lowercase: the unique constraint is case-sensitive, so without this
// "Sam@x.com" and "sam@x.com" would be two accounts. 255 is the size of users.email.
const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(255));

// The second argument adds rules the database can't express (email format, minimum
// lengths) on top of the column rules (varchar(255)).
export const registerSchema = createInsertSchema(users, {
    email: emailSchema,
    username: (s) => s.trim().min(3),
})
    .pick({ email: true, username: true, firstName: true, lastName: true })
    // IMPROVEMENT: the column is now `passwordHash` (it stores the Argon2id hash), so the
    // plain password the user types is added with .extend() rather than taken from the table.
    // The rules live in src/auth/passwords.ts. The password is never trimmed or changed:
    // we must hash exactly what the user typed.
    .extend({
        password: z.string()
            .refine(isAcceptableLength, {
                message: `Password must be ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters`,
            })
            .refine((p) => !isBlockedPassword(p), { message: 'This password is too common' }),
    })
    // The first thing an attacker tries is the user's own email or username.
    .refine(
        ({ password, email, username }) =>
            ![email, username.toLowerCase()].includes(password.toLowerCase()),
        { path: ['password'], message: 'Password must not be your email or username' },
    );

export type RegisterInput = z.infer<typeof registerSchema>;

// Login isn't an insert into a table, so it stays hand-written.
export const loginSchema = z.object({
    email: emailSchema,
    // WHY no strength rules: those belong to sign-up. Here the password is right or wrong.
    // WHY a maximum: it stops someone from making us hash huge strings. Never trimmed.
    password: z.string().min(1).max(512),
});

export type LoginInput = z.infer<typeof loginSchema>;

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
