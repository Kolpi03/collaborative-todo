import { config } from 'dotenv';

// Loaded before anything imports `src/config/env`, so the suite always talks to
// the dedicated test database rather than the development one.
config({ path: '.env.test' });
