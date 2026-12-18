import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';

import { adminWorkerProgram } from './workers.stack.js';

export const AdminStack = Alchemy.Stack(
  'LpstAdmin',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  adminWorkerProgram
);

export default AdminStack;
