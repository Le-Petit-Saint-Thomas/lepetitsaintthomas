import { buildAssetsApp } from '@presentation/assets-app';

// Override the normal image command only for the rollback asset process;
// never execute Prisma migrations or initialize the application writer here.
buildAssetsApp().listen(process.env.PORT ?? 4000);
