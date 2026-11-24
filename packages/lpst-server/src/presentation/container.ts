import type { Dependencies as ApplicationDependencies } from '@application/di';
import { buildApplication } from '@application/di';
import type { Dependencies as InfrastructureDependencies } from '@infrastructure/di';
import { buildInfrastructure } from '@infrastructure/di';
import { createContainer } from 'awilix';

export type Dependencies = Pick<
  InfrastructureDependencies,
  | 'mail'
  | 'logger'
  | 'userRepository'
  | 'menuRepository'
  | 'storageService'
  | 'announcementRepository'
> &
  ApplicationDependencies;

export const buildContainer = (): Dependencies => {
  const container = createContainer();

  container.register({
    ...buildInfrastructure(),
    ...buildApplication(),
  });

  return container.cradle;
};
