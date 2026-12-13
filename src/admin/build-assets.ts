/*
 * Run at image build time: bundling is too slow and memory-hungry for the free instance.
 * AdminJS only writes a bundle in production mode, and reads the mode when first imported, so it
 * is set here rather than left to whoever runs the script.
 */
process.env.NODE_ENV = 'production';

const { default: AdminJS } = await import('adminjs');
const { createComponents } = await import('./components.js');

const { loader } = createComponents();
await new AdminJS({ componentLoader: loader }).initialize();

console.log('AdminJS components bundled');
