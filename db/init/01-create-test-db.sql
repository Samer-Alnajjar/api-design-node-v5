-- Runs once, the first time the Postgres container starts with an empty volume.
-- POSTGRES_DB in docker-compose.yaml creates the dev database (habit_tracker_db);
-- this creates a separate database for tests so test runs never touch dev data.
CREATE DATABASE habit_tracker_test;
