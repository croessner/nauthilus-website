import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// A short, curated reading list. Never publish raw files from the workspace.
const resources = [
  ['Admin questions', '/admin-guide/', 'IMAP logins, browser MFA, API authorization and central policies.'],
  ['Documentation', '/docs/intro/', 'Current documentation and support.'],
  ['Getting started', '/docs/about/getting-started/', 'Set up a first installation.'],
  ['Policy configuration', '/docs/configuration/auth-policy/', 'Namespaces, targets, rules and outcomes.'],
  ['Mail authentication', '/docs/rest-api/', 'Authentication endpoints, headers and trusted proxies.'],
  ['Brute force protection', '/docs/configuration/brute-force/', 'Failure counting and network bans.'],
  ['MFA assurance', '/docs/configuration/idp/mfa-assurance/', 'Step-up requirements for OIDC and SAML.'],
  ['Policy API', '/docs/guides/generic-policy-api/', 'Evaluate a resource and interpret the decision.'],
  ['Identity proxy', '/docs/configuration/identity-proxy/', 'Connect an identity edge to a central authority.'],
  ['API reference', '/docs/api-reference/', 'HTTP operations and OpenAPI downloads.'],
];

export default function searchIndexes({siteConfig}) {
  return {
    name: 'nauthilus-search-indexes',
    async postBuild({outDir, routesPaths}) {
      const absolute = path => new URL(path, siteConfig.url).href;
      const routes = new Set(routesPaths);
      const current = siteConfig.customFields.docsVersion;
      const links = resources.map(([name, path, summary]) => {
        if (!routes.has(path)) throw new Error(`Missing guide destination: ${path}`);
        return `- [${name}](${absolute(path)}): ${summary}`;
      });
      const overview = [
        '# Nauthilus',
        '',
        '> Nauthilus is an open source policy engine for authentication and authorization across mail, web sign-in and APIs.',
        '',
        `## Current documentation (${current})`,
        '',
        ...links,
        '',
        '## Project',
        '',
        `- [Nauthilus](${absolute('/')}): Product overview and integration examples.`,
        '- [Source code](https://github.com/croessner/nauthilus): Go implementation and GPLv3 license.',
        '',
      ];
      await Promise.all([
        writeFile(join(outDir, 'llms.txt'), overview.join('\n')),
        writeFile(join(outDir, 'robots.txt'), [
          'User-agent: OAI-SearchBot',
          'Allow: /',
          '',
          `Sitemap: ${absolute('/sitemap.xml')}`,
          '',
        ].join('\n')),
      ]);
    },
  };
}
