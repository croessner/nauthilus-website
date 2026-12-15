import {PageMetadata} from '@docusaurus/theme-common';
import {useDoc, useDocsVersion} from '@docusaurus/plugin-content-docs/client';

// Distinguish references from configuration guides without renaming sidebar items.
const pageNames = {
  intro: 'Documentation',
  'configuration/brute-force': 'Configure brute force protection',
  'configuration/native-go-plugins': 'Configure native Go plugins',
  'developer/go-plugins/api-reference/services': 'Go plugin host services API',
};

export default function DocItemMetadata() {
  const {metadata, frontMatter, assets} = useDoc();
  const {label} = useDocsVersion();
  const {id} = metadata;
  let title = pageNames[id] || metadata.title;
  let description = metadata.description;

  if (id === 'intro') {
    description = `Explore Nauthilus ${label} documentation, find configuration and API guides, and get support for your installation.`;
  } else if (id.includes('/schemas/')) {
    const api = id.includes('/idp/') ? 'IdP' : 'Management';
    description ||= `Inspect the ${title} schema in the Nauthilus ${label} ${api} API and check its data types against your integration.`;
    title = `${title} · ${api} API`;
  } else if (id.startsWith('api-reference/management/')) {
    // The operation ID is not the HTTP verb. Read the generated OpenAPI metadata.
    const method = frontMatter.sidebar_class_name?.match(/^(get|post|put|delete|patch) api-method$/);
    if (method) title = `${method[1].toUpperCase()} · ${title}`;
  }

  return (
    <PageMetadata
      title={`${title} · ${label}`}
      description={description}
      keywords={frontMatter.keywords}
      image={assets.image ?? frontMatter.image}
    />
  );
}
