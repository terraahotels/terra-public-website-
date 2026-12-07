import React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './styles/terraa.css';

declare global {
  interface Window {
    __INITIAL_DATA__?: Record<string, any>;
  }
}

const container = document.getElementById('root')!;
const initialData = window.__INITIAL_DATA__ || {};

const element = (
  <BrowserRouter>
    <App initialData={initialData} />
  </BrowserRouter>
);

if (container.innerHTML && !container.innerHTML.includes('<!--app-html-->')) {
  hydrateRoot(container, element);
} else {
  createRoot(container).render(element);
}
