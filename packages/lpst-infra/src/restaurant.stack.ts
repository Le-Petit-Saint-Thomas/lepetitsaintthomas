import * as Cloudflare from '@alchemy.run/cloudflare';
import * as Alchemy from 'alchemy';

import { restaurantWorkerProgram } from './workers.stack.js';

export const RestaurantStack = Alchemy.Stack(
  'LpstRestaurant',
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  restaurantWorkerProgram
);

export default RestaurantStack;
