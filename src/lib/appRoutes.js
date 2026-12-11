// Reserved top-level slugs that must NEVER be treated as dynamic card IDs.
// Add any new static app page here to prevent route collisions with /:cardId.
export const RESERVED_APP_ROUTES = new Set([
  '',
  'id-maker',
  'downloads',
  'pdf-tools',
  'multi-card',
  'smart-cropper-online',
  'photocutter',
  'guides',
  'about',
  'privacy',
  'contact',
  'assets',
  'admin',
  'api',
])
