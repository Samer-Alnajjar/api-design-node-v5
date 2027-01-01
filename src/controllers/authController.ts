import type { RequestHandler } from 'express';
import { signAccessToken } from '../auth/accessToken.ts';
import { hashPassword } from '../auth/passwords.ts';
import { db } from '../db/connection.ts';
import { users } from '../db/schema.ts';
import type { RegisterInput } from '../validation/schemas.ts';

// No try/catch: Express 5 passes a rejected async handler to errorHandler, which
// answers 500 without leaking details.
export const register: RequestHandler = async (req, res) => {
    // Take the plain password out first, so it can't be stored or returned by accident.
    const { password, ...profile } = req.body as RegisterInput; // checked by validate()
    const passwordHash = await hashPassword(password);

    // WHY no "is this email taken?" query first: two requests could both see "no" and both
    // insert. The unique constraints decide in one statement; a conflict returns no row.
    const [user] = await db
        .insert(users)
        .values({ ...profile, passwordHash })
        .onConflictDoNothing()
        // WHY list the fields: a bare .returning() would include passwordHash.
        .returning({ id: users.id, email: users.email, username: users.username });

    if (!user) {
        // One message for both cases, so we don't say which of the two exists.
        res.status(409).json({ error: 'Email or username is already in use' });
        return;
    }

    const token = await signAccessToken(user.id);
    res.set('Cache-Control', 'no-store'); // the body holds a token: never cache it
    res.status(201).json({ message: 'User registered successfully', user, token });
};
