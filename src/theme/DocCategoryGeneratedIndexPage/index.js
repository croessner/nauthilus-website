import Original from '@theme-original/DocCategoryGeneratedIndexPage';
import {PageMetadata} from '@docusaurus/theme-common';
import {useDocsVersion, useCurrentSidebarCategory} from '@docusaurus/plugin-content-docs/client';

export default function Category(props) {
  const {title, description} = props.categoryGeneratedIndex;
  const {label} = useDocsVersion();
  const topics = useCurrentSidebarCategory().items.map(item => item.label).filter(Boolean).slice(0, 3);

  return (
    <>
      <Original {...props}/>
      <PageMetadata
        title={`${title} guides · ${label}`}
        description={description || `Browse ${title} in Nauthilus ${label} documentation. ${topics.join(', ')}.`}
      />
    </>
  );
}
