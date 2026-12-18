import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';

import { housingWorkerProgram } from './workers.stack.js';

export const HousingStack = Alchemy.Stack(
  'LpstHousing',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  housingWorkerProgram
);

export default HousingStack;
