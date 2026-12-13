import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

const rootEl = document.getElementById('root')!;
const hasSsrPayload =
  rootEl.hasChildNodes() && Boolean(document.getElementById('__PORTFOLIO_DATA__'));

const tree = (
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (hasSsrPayload) {
  ReactDOM.hydrateRoot(rootEl, tree);
} else {
  ReactDOM.createRoot(rootEl).render(tree);
}
