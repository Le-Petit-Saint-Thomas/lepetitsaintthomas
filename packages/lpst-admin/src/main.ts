import './styles/app.css';
import { DevTools } from '@effect/ui-devtools';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';

import { AdminBackendLive } from './api/AdminBackend.ts';
import { AdminApp } from './App.ts';
import { AdminCommandsLive } from './app/AdminCommands.ts';
import { AdminRoute } from './routes.ts';

const rootElement = globalThis.document.querySelector('#app');

if (rootElement !== null) {
  const devToolsLayer = import.meta.env.DEV
    ? DevTools.layer({
        position: 'BottomRight',
        server: 'http://127.0.0.1:4774',
      })
    : Layer.empty;

  const appLayers = Layer.mergeAll(
    BrowserRouter.layer({ routes: AdminRoute }),
    AdminCommandsLive.pipe(Layer.provide(AdminBackendLive)),
    devToolsLayer
  );

  const main = BrowserHost.mount(
    AdminApp,
    Router.props(AdminRoute),
    rootElement
  ).pipe(Layer.provide(appLayers));

  Effect.runFork(Layer.launch(main));
}
