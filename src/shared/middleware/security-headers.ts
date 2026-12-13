import helmet from 'helmet';

const SELF = "'self'";
/** AdminJS renders inline scripts and styled-components; see README "Known limitations". */
const INLINE = "'unsafe-inline'";
const NONE = "'none'";

export function securityHeaders(options: { secure: boolean }) {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: [SELF],
        scriptSrc: [SELF, INLINE],
        styleSrc: [SELF, INLINE, 'https://fonts.googleapis.com'],
        fontSrc: [SELF, 'data:', 'https://fonts.gstatic.com'],
        imgSrc: [SELF, 'data:', 'blob:'],
        connectSrc: [SELF],
        objectSrc: [NONE],
        frameAncestors: [NONE],
        formAction: [SELF],
        upgradeInsecureRequests: options.secure ? [] : null,
      },
    },
    strictTransportSecurity: options.secure,
  });
}
