import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';

import { apiWorkerProgram } from './workers.stack.js';

export const ApiStack = Alchemy.Stack(
  'LpstApi',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  apiWorkerProgram
);

export default ApiStack;
