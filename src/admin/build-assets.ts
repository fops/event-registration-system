import AdminJS from 'adminjs';
import { createComponents } from './components.js';

// Run once at image build time: bundling is too slow and memory-hungry for the free instance.
const { loader } = createComponents();
await new AdminJS({ componentLoader: loader }).initialize();
console.log('AdminJS components bundled');
