import { createRoot } from 'react-dom/client';
import { App } from './main-app';

export { App };

// Mount point
createRoot(document.getElementById('root')!).render(<App />);
