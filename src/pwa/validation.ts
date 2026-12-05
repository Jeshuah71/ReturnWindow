import { config } from 'zod';

// Set this before shared schemas are constructed so CSP can block dynamic code generation.
config({ jitless: true });
