import { IRouter } from 'express';
import { Dependencies } from '@presentation/container';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const Auth = ({ dependencies, router }: { dependencies: Dependencies; router: IRouter }) => {
  return router;
};
