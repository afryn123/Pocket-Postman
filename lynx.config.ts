import { pluginQRCode } from '@lynx-js/qrcode-rsbuild-plugin';
import { pluginReactLynx } from '@lynx-js/react-rsbuild-plugin';
import { defineConfig } from '@lynx-js/rspeedy';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';

export default defineConfig({
  plugins: [
    pluginQRCode({
      schema(url) {
        return `${url}?fullscreen=true`;
      },
    }),
    pluginReactLynx({
      // Use flexbox as the default layout and let text styles inherit,
      // which keeps the stylesheet small and predictable.
      defaultDisplayLinear: false,
      enableCSSInheritance: true,
    }),
    pluginTypeCheck(),
  ],
});
