// @ts-check
// `@type` JSDoc annotations allow editor autocompletion and type checking
// (when paired with `@ts-check`).
// There are various equivalent ways to declare your Docusaurus config.
// See: https://docusaurus.io/docs/api/docusaurus-config

import {themes as prismThemes} from 'prism-react-renderer';
import { createRequire } from 'module';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Determine the latest product release including patch (e.g. 4.1.2).
const require = createRequire(import.meta.url);
const latestProductVersion =
  process.env.NAUTHILUS_LATEST_VERSION ||
  (() => {
    try {
      // optional JSON file maintained by CI
      // { "version": "4.1.2" }
      return require('./latest-version.json').version;
    } catch (_) {
      return undefined;
    }
  })() ||
  '4.2.4';

// The docs dropdown should display major.minor only.
const latestDocsVersionLabel = latestProductVersion.split('.').slice(0, 2).join('.');

async function generateDocumentationSidebar(args) {
  const items = await args.defaultSidebarItemsGenerator(args);

  // Generated OpenAPI documents belong to the current/Next docs tree. Keep
  // frozen version sidebars on their own committed snapshot IDs.
  if (args.version.versionName !== 'current') {
    return items;
  }

  if (!items.some(isAPIReferenceCategory)) {
    return items;
  }

  const apiReferenceSidebar = await loadAPIReferenceSidebar();

  if (!apiReferenceSidebar) {
    return items;
  }

  return items.map((item) => {
    if (isAPIReferenceCategory(item)) {
      return apiReferenceSidebar;
    }

    return item;
  });
}

function isAPIReferenceCategory(item) {
  return item.type === 'category' && item.label === 'API Reference';
}

async function loadAPIReferenceSidebar() {
  const [managementItems, idpItems] = await Promise.all([
    loadGeneratedOpenAPISidebar('management'),
    loadGeneratedOpenAPISidebar('idp'),
  ]);

  if (!managementItems || !idpItems) {
    return undefined;
  }

  return {
    type: 'category',
    label: 'API Reference',
    link: {
      type: 'doc',
      id: 'api-reference/index',
    },
    collapsed: true,
    items: [
      createOpenAPICategory('Management API', managementItems),
      createOpenAPICategory('IdP API', idpItems),
    ],
  };
}

async function loadGeneratedOpenAPISidebar(key) {
  const sidebarPath = fileURLToPath(new URL(`./docs/api-reference/${key}/sidebar.ts`, import.meta.url));

  if (!fs.existsSync(sidebarPath)) {
    return undefined;
  }

  const module = require(sidebarPath);

  return module.default;
}

function createOpenAPICategory(label, items) {
  const [overviewItem, ...apiItems] = items;
  const link = overviewItem?.type === 'doc'
    ? { type: 'doc', id: overviewItem.id }
    : undefined;

  return {
    type: 'category',
    label,
    ...(link && { link }),
    collapsed: true,
    items: apiItems,
  };
}

// cookbookFilesPlugin lets documentation pages embed the Lua Cookbook files from static/cookbook with
// `import text from '@site/static/cookbook/<recipe>/<file>?raw'`, so every file has one source, and packs one
// download archive per recipe into build/cookbook/<recipe>.tar.gz.
function cookbookFilesPlugin() {
  return {
    name: 'cookbook-files',
    configureWebpack() {
      return {
        module: {
          rules: [{resourceQuery: /raw/, type: 'asset/source'}],
        },
      };
    },
    async postBuild({outDir}) {
      const {execFileSync} = await import('node:child_process');
      const path = await import('node:path');
      const cookbookDir = path.join('static', 'cookbook');

      for (const entry of fs.readdirSync(cookbookDir, {withFileTypes: true})) {
        if (!entry.isDirectory() || entry.name === 'lib') {
          continue;
        }

        // setup.sh of a recipe creates local key material (tls/, secrets/); it must never be published.
        for (const local of ['tls', 'secrets']) {
          fs.rmSync(path.join(outDir, 'cookbook', entry.name, local), {recursive: true, force: true});
        }

        execFileSync('tar', [
          '--exclude', '.DS_Store', '--exclude', 'tls', '--exclude', 'secrets',
          '-czf', path.join(outDir, 'cookbook', `${entry.name}.tar.gz`),
          '-C', 'static', 'cookbook/lib', `cookbook/${entry.name}`, 'cookbook/run-all.sh',
        ], {env: {...process.env, COPYFILE_DISABLE: '1'}});
      }
    },
  };
}

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Nauthilus',
  tagline: 'Central policy engine for authentication and authorization',
  favicon: 'img/favicon.ico',
  onBrokenAnchors: "ignore",

  // Set the production url of your site here
  url: 'https://nauthilus.org',
  // Set the /<baseUrl>/ pathname under which your site is served
  // For GitHub pages deployment, it is often '/<projectName>/'
  baseUrl: '/',

  // GitHub pages deployment config.
  // If you aren't using GitHub pages, you don't need these.
  organizationName: 'croessner', // Usually your GitHub org/user name.
  projectName: 'nauthilus', // Usually your repo name.

  onBrokenLinks: 'throw',

  // Even if you don't use internationalization, you can use this field to set
  // useful metadata like html lang. For example, if your site is Chinese, you
  // may want to replace "en" with "zh-Hans".
  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          sidebarPath: './sidebars.js',
          sidebarItemsGenerator: generateDocumentationSidebar,
          docItemComponent: '@theme/ApiItem',
          // Please change this to your repo.
          // Remove this to remove the "edit this page" links.
          editUrl:
            'https://github.com/croessner/nauthilus-website/tree/main',
          // `lastVersion` must reference an existing docs snapshot id from `versions.json`.
          // The latest snapshot on disk is `4.2`; the navbar badge reflects the full product release, for example `4.2.0`.
          lastVersion: '4.2',
          versions: {
            current: {
              label: 'Next',
              banner: 'unreleased',
            },
            '4.2': {
              label: latestDocsVersionLabel,
              banner: 'none',
            },
            '4.1': {
              label: '4.1',
              banner: 'none',
            },
            '4.0': {
              label: '4.0',
              banner: 'none',
            },
            '3.1': {
              label: '3.1',
              banner: 'none',
            },
            '3.0': {
              label: '3.0',
              banner: 'none',
            },
            '2.1': {
              label: '2.1',
              banner: 'none',
            },
            '2.0.0': {
              label: '2.0',
              banner: 'none',
            },
            '1.12': {
              label: '1.12',
              banner: 'none',
            },
            '1.11': {
              label: '1.11',
              banner: 'none',
            },
            '1.10': {
              label: '1.10',
              banner: 'none',
            },
          },
        },
        blog: {
          showReadingTime: true,
          editUrl: 'https://github.com/croessner/nauthilus-website/tree/main',
        },
        theme: {
          customCss: ['./src/css/custom.css', './src/css/reading.css'],
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      colorMode: {
        defaultMode: 'dark',
        disableSwitch: false,
        respectPrefersColorScheme: true,
      },
      mermaid: {
        theme: { light: 'default', dark: 'dark' },
      },
      api: {
        authPersistence: false,
        requestCredentials: 'same-origin',
        requestTimeout: 60000,
      },
      metadata: [
        { name: 'keywords', content: 'policy engine, policy decision point, authentication, authorization, brute-force protection, OIDC, SAML2, MFA, IMAP, SMTP, Dovecot, Postfix, LDAP' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { property: 'og:title', content: 'Nauthilus - Central policy engine for authentication and authorization' },
        { property: 'og:description', content: 'One consistent decision for mail, web SSO, APIs and identity flows. Facts in, decision out: open source, observable, safe to change live.' },
        { property: 'og:url', content: 'https://nauthilus.org' },
        { name: 'twitter:title', content: 'Nauthilus - Central policy engine for authentication and authorization' },
        { name: 'twitter:description', content: 'One consistent decision for mail, web SSO, APIs and identity flows. Facts in, decision out: open source, observable, safe to change live.' },
      ],
      headTags: [
        // Declare a <link> preconnect tag
        {
          tagName: 'link',
          attributes: {
            rel: 'preconnect',
            href: 'https://nauthilus.org',
          },
        },
        // Declare some json-ld structured data
        {
          tagName: 'script',
          attributes: {
            type: 'application/ld+json',
          },
          innerHTML: JSON.stringify({
            '@context': 'https://schema.org/',
            '@type': 'Organization',
            name: 'Nauthilus',
            url: 'https://nauthilus.org/',
            logo: 'https://nauthilus.org/img/logo.png',
          }),
        },
      ],

      // Social card (og:image / twitter:image), taken from the promo video.
      image: 'img/nauthilus-social-card.jpg',
      navbar: {
        title: 'Nauthilus',
        logo: {
          alt: 'Nauthilus Logo',
          src: 'img/logo.png',
        },
        items: [
          {
            type: 'docSidebar',
            sidebarId: 'documentationSidebar',
            position: 'left',
            label: 'Documentation',
          },
          // Versions dropdown (docs versioning)
          {
            type: 'docsVersionDropdown',
            position: 'right',
            dropdownActiveClassDisabled: true
          },
          // Compact badge showing the latest product version incl. patch
          {
            label: `v${latestProductVersion}`,
            position: 'right',
            href: `https://github.com/croessner/nauthilus/releases/tag/v${latestProductVersion}`,
            className: 'navbar__item--version-badge',
          },
          {to: '/blog', label: 'Blog', position: 'left'},
          {
            href: 'https://github.com/croessner/nauthilus',
            label: 'GitHub',
            position: 'right',
          },
        ],
      },

      footer: {
        style: 'dark',
        links: [
          {
            title: 'Docs',
            items: [
              {
                label: 'Documentation',
                to: '/docs/intro',
              },
            ],
          },
          {
            title: 'Legal information',
            items: [
              {
                label: 'Imprint',
                to: '/imprint',
              },
              {
                label: 'Impressum',
                to: '/de/impressum',
              },
              {
                label: 'Privacy policy',
                to: '/privacy-policy',
              },
              {
                label: 'Datenschutzerklärung',
                to: '/de/datenschutz',
              },
            ],
          },
          /*
          {
            title: 'Community',
            items: [
              {
                label: 'Stack Overflow',
                href: 'https://stackoverflow.com/questions/tagged/docusaurus',
              },
              {
                label: 'Discord',
                href: 'https://discordapp.com/invite/docusaurus',
              },
              {
                label: 'Twitter',
                href: 'https://twitter.com/docusaurus',
              },
            ],
          },
          */
          {
            title: 'More',
            items: [
              /*
              {
                label: 'Blog',
                to: '/blog',
              },
              */
              {
                label: 'GitHub',
                href: 'https://github.com/croessner/nauthilus',
              },
            ],
          },
        ],
        copyright: `Copyright © ${new Date().getFullYear()} Nauthilus, R.N.S.. Built with Docusaurus.`,
      },

      prism: {
        theme: prismThemes.vsLight,
        darkTheme: prismThemes.vsDark,
        additionalLanguages: ['lua', 'yaml', 'bash', 'sql'],
      },
    }),

  markdown: {
    mermaid: true,
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },
  plugins: [
    cookbookFilesPlugin,
    [
      'docusaurus-plugin-openapi-docs',
      {
        id: 'openapi',
        docsPluginId: 'classic',
        config: {
          management: {
            specPath: 'static/openapi/management.yaml',
            outputDir: 'docs/api-reference/management',
            downloadUrl: '/openapi/management.yaml',
            showSchemas: true,
            sidebarOptions: {
              groupPathsBy: 'tag',
              sidebarCollapsed: true,
            },
          },
          idp: {
            specPath: 'static/openapi/idp.yaml',
            outputDir: 'docs/api-reference/idp',
            downloadUrl: '/openapi/idp.yaml',
            showSchemas: true,
            sidebarOptions: {
              groupPathsBy: 'tag',
              sidebarCollapsed: true,
            },
          },
        },
      },
    ],
  ],
  themes: [
    'docusaurus-theme-openapi-docs',
    '@docusaurus/theme-mermaid',
    [
      require.resolve('@easyops-cn/docusaurus-search-local'),
      {
        hashed: true,
        language: ['en'],
        highlightSearchTermsOnTargetPage: true,
        indexBlog: false,
      },
    ],
  ],
};

export default config;
