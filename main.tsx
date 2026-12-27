import { createRoot } from 'react-dom/client';
import { App } from './main-app';
import { ScreenBoundary } from './error-boundary';

export { App };

// Mount point
createRoot(document.getElementById('root')!).render(<ScreenBoundary><App /></ScreenBoundary>);
