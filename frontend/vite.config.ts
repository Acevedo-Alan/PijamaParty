/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { createReadStream, existsSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { checkHtmlTemplates } from './scripts/htmlTemplates.ts';

/** The Latin file of the body text weight (Inter 500, styles/base.css), which every page paints with. */
const BODY_FONT = /\/inter-latin-500-normal-[^/]+\.woff2$/;

/**
 * T-E6-02 (RNF-11): preloads the body font from index.html, so its download starts with the HTML instead of after
 * the CSS. Its file name carries a hash, so the tag is written at build time; a build without it fails.
 */
function preloadBodyFont(): Plugin {
  return {
    name: 'preload-body-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { bundle }) {
        const font = Object.keys(bundle ?? {}).find((fileName) => BODY_FONT.test(`/${fileName}`));
        if (font === undefined) {
          throw new Error('The body font (Inter 500, latin, woff2) is not in the build');
        }
        return [
          {
            tag: 'link',
            attrs: { rel: 'preload', href: `/${font}`, as: 'font', type: 'font/woff2', crossorigin: '' },
            injectTo: 'head',
          },
        ];
      },
    },
  };
}

/** The first carousel photo of the home page (homeContent.ts, FAMILY_PHOTO): its phone files, then its wide ones. */
const HERO_PHONE_FILES = [
  /^assets\/hero-family-640-[^/]+\.webp$/,
  /^assets\/hero-family-768-[^/]+\.webp$/,
  /^assets\/hero-family-896-[^/]+\.webp$/,
];
const HERO_WIDE_FILES = [/^assets\/hero-family-wide-1280-[^/]+\.webp$/, /^assets\/hero-family-wide-1920-[^/]+\.webp$/];
/** The letter of the store's titles, the carousel's among them. */
const TITLE_FONT_FILE = /^assets\/fraunces-latin-600-normal-[\w-]+\.woff2$/;

/**
 * T-E6-28 (RNF-11): the home page's largest paint is the carousel's first photo, which the app asks for only after
 * its code ran. Caddy answers `/` (and only `/`) with this copy of index.html, which preloads that photo from the
 * HTML, so its download starts with the page's code instead of after it. The tags mirror what the carousel preloads
 * (HeroCarousel.tsx): the same files, `sizes` and media, each screen the photo it shows. Any other page is served
 * the plain index.html, so a product page or a listing does not download a photo it does not show. The file names
 * carry a hash, so the file is written at build time; a build without the photos fails.
 */
function preloadHeroPhoto(): Plugin {
  const NARROW_MEDIA = '(max-width: 699.98px)';
  const WIDE_MEDIA = '(min-width: 700px)';
  const bundleFile = (names: string[], pattern: RegExp): string => {
    const found = names.find((name) => pattern.test(name));
    if (found === undefined) {
      throw new Error(`The home photo ${String(pattern)} is not in the build`);
    }
    return `/${found}`;
  };
  const tag = (files: string[], widths: number[], media: string): string => {
    const first = files[0] ?? '';
    const srcset = files.map((file, index) => `${file} ${String(widths[index])}w`).join(', ');
    return `<link rel="preload" as="image" href="${first}" imagesrcset="${srcset}" imagesizes="100vw" fetchpriority="high" media="${media}" />`;
  };
  return {
    name: 'preload-hero-photo',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const index = bundle['index.html'];
      if (index === undefined || index.type !== 'asset' || typeof index.source !== 'string') {
        throw new Error('index.html is not in the build');
      }
      const names = Object.keys(bundle);
      const phone = HERO_PHONE_FILES.map((pattern) => bundleFile(names, pattern));
      const wide = HERO_WIDE_FILES.map((pattern) => bundleFile(names, pattern));
      // T-E6-35: and the letter of the titles over it, which otherwise waits for the script and the styles. Only that one:
      // with the bolder Inter too the photo arrives no sooner.
      const title = bundleFile(names, TITLE_FONT_FILE);
      const font = `<link rel="preload" as="font" type="font/woff2" href="${title}" crossorigin />`;
      const tags = `${font}\n    ${tag(phone, [640, 768, 896], NARROW_MEDIA)}\n    ${tag(wide, [1280, 1920], WIDE_MEDIA)}\n  `;
      if (!index.source.includes('</head>')) {
        throw new Error('index.html has no </head> to put the preloads before');
      }
      this.emitFile({ type: 'asset', fileName: 'home.html', source: index.source.replace('</head>', `${tags}</head>`) });
    },
  };
}

/** T-E3-43: the build stops if its HTML has templates besides the nonce's; once written, so public/ counts too. */
function onlyNonceTemplate(): Plugin {
  let folder = '';
  return {
    name: 'only-nonce-template',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      folder = resolve(config.root, config.build.outDir);
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      handler(error) {
        // A build that already failed tells its own reason.
        if (error === undefined) {
          checkHtmlTemplates(folder);
        }
      },
    },
  };
}

/**
 * T-E6-28 (RNF-11): what every page of the store loads goes in two files, the libraries and the store's own code, with
 * one stylesheet. Left to itself the bundler gives each module that a lazy chunk also uses (the back office, above all)
 * a file of its own, so a new import there added requests, even a second stylesheet, before the store's first paint.
 */
function firstLoadChunks() {
  let firstLoad: Set<string> | undefined;
  const group = (part: 'vendor' | 'store') => (id: string, bundle: { getModuleInfo: (id: string) => { importedIds: string[] } | null }) => {
    if (firstLoad === undefined) {
      firstLoad = new Set([resolve(import.meta.dirname, 'src/main.tsx').replaceAll('\\', '/')]);
      // A Set grows while it is walked: this reaches every static import, and none of the lazy ones.
      for (const module of firstLoad) {
        for (const imported of bundle.getModuleInfo(module)?.importedIds ?? []) {
          firstLoad.add(imported);
        }
      }
    }
    // earlyProduct.ts runs before all this, on its own.
    if (!firstLoad.has(id) || id.endsWith('/src/earlyProduct.ts')) {
      return null;
    }
    // The fonts' CSS too goes with the store's: one stylesheet holds the first paint, not two.
    return part === (id.includes('/node_modules/') && !id.endsWith('.css') ? 'vendor' : 'store') ? part : null;
  };
  // The libraries first: a group also takes what its modules import, and the store's code imports them all.
  return [
    { name: group('vendor'), debugName: 'vendor', priority: 2 },
    { name: group('store'), debugName: 'store', priority: 1 },
  ];
}

/**
 * T-E6-02 (RNF-11): the product request that starts while the app's bundle downloads (src/earlyProduct.ts). It has to
 * be a file of its own: left as a second script of index.html the build folds it into the main bundle, where it would
 * run only after that downloads. In dev the module is served as it is.
 */
function earlyProduct(): Plugin {
  const source = resolve(import.meta.dirname, 'src/earlyProduct.ts');
  return {
    name: 'early-product',
    buildStart() {
      if (this.environment.mode === 'build') {
        this.emitFile({ type: 'chunk', id: source, name: 'earlyProduct', preserveSignature: false });
      }
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, { server, bundle }) {
        const built = Object.values(bundle ?? {}).find((chunk) => chunk.type === 'chunk' && chunk.name === 'earlyProduct');
        const src = server === undefined ? built && `/${built.fileName}` : '/src/earlyProduct.ts';
        if (src === undefined) {
          throw new Error('The early product script is not in the build');
        }
        return [
          {
            tag: 'script',
            attrs: { type: 'module', async: true, src },
            injectTo: 'head-prepend',
          },
        ];
      },
    },
  };
}

/**
 * UC-06, dev only: the uploaded photos at /uploads/*, as Caddy serves them in production (deploy/caddy/Caddyfile):
 * WebP files only, from the backend's UPLOADS_DIR (its default /srv/uploads resolves to the same folder for Node and
 * Java). Only the file name is used, so a request never leaves that folder.
 */
function serveUploads(): Plugin {
  const folder = resolve(process.env.UPLOADS_DIR ?? '/srv/uploads');
  return {
    name: 'serve-uploads',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/uploads', (request, response) => {
        const name = basename(decodeURIComponent((request.url ?? '').split('?')[0] ?? ''));
        const file = join(folder, name);
        if (!name.endsWith('.webp') || !existsSync(file)) {
          response.statusCode = 404;
          response.end();
          return;
        }
        response.setHeader('Content-Type', 'image/webp');
        createReadStream(file).pipe(response);
      });
    },
  };
}

// Same origin as production: Caddy serves the build at / and routes /api/* to the backend (E0 plan), so there is
// no CORS and cookies stay first-party. In dev, Vite proxies /api to the local backend and serves the uploads.
export default defineConfig({
  // Tailwind only builds what the back office stylesheet imports (D-E8-12): the storefront's CSS stays as it is.
  plugins: [react(), tailwindcss(), preloadBodyFont(), preloadHeroPhoto(), earlyProduct(), serveUploads(), onlyNonceTemplate()],
  build: {
    // Fonts are always files: the CSP's font-src allows 'self' only (T-E6-03), and a small subset inlined as a data:
    // URL (a small subset is under the 4 KB default) would be blocked and weigh on the render-blocking CSS. So is the
    // logo (T-E6-35): inlined, its smallest size travels in the script of every page, and phones show a larger one.
    assetsInlineLimit: (file) => (/\.woff2?$|\/brand\/logo-\d+\.webp$/.test(file.replaceAll('\\', '/')) ? false : undefined),
    rolldownOptions: { output: { codeSplitting: { groups: firstLoadChunks() } } },
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
  },
});
