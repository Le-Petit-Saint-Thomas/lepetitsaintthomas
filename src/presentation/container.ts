import { createContainer } from 'awilix';
import { buildApplication, Dependencies as ApplicationDependencies } from '@application/di';
import {
  buildInfrastructure,
  Dependencies as InfrastructureDependencies,
} from '@infrastructure/di';

export type Dependencies = Pick<InfrastructureDependencies, 'mail' | 'logger'> &
  ApplicationDependencies;

export const buildContainer = () => {
  const container = createContainer();

  container.register({
    ...buildInfrastructure(),
    ...buildApplication(),
  });

  return container.cradle as Dependencies;
};
