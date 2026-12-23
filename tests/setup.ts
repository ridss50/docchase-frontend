import '@testing-library/jest-dom';
import { configure } from '@testing-library/react';

// Slow machines need longer than the default second to finish a render.
configure({ asyncUtilTimeout: 8000 });
jest.setTimeout(40_000);

class Observer { observe() {} unobserve() {} disconnect() {} }
// jsdom has neither observer. Without IntersectionObserver, next/link falls back to an idle callback that
// updates its state some time after rendering, outside any act() scope.
class Intersections extends Observer { readonly root = null; readonly rootMargin = ''; readonly thresholds: number[] = []; takeRecords(): [] { return []; } }
Object.assign(globalThis, { ResizeObserver: Observer, IntersectionObserver: Intersections });
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;
window.matchMedia = ((query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
window.scrollTo = () => undefined;
