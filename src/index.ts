import app from './server.ts';

import { env } from '../env.ts';

app.listen(env.PORT, () => {
    console.log(`Server is running on port: ${env.PORT}`);
    console.log(`Environment: ${env.NODE_ENV}`);
})