import { buildApp } from './app';
import { buildContainer } from './container';

const dependencies = buildContainer();
const PORT = process.env.PORT ?? 8080;

buildApp(dependencies).listen(PORT, () => {
  dependencies.logger.info({ message: `Server is running at: http://localhost:${PORT}` });
});
