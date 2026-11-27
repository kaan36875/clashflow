import '@atlaskit/css-reset';
import React from 'react';
import { createRoot } from 'react-dom/client';
import { enableTheme } from '../../src/api';
import { App } from '../../src/project/App';

enableTheme();
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
