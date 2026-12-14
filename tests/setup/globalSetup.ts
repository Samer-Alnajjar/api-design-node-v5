// Runs once before all test files (see vitest.config.ts).
// Route tests mock the database, so there is nothing to prepare yet.
// When database tests are added, migrate/clean the TEST database here.
export async function setup() {}

export async function teardown() {}
