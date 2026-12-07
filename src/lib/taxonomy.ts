// src/lib/taxonomy.ts — the wiki's binding of the shared taxonomy engine.
//
// The mechanism (facets counted against every OTHER active filter, values read
// from the data rather than the declared options, the A–Z index, shared-facet
// related ranking, one href contract) lives in `wiki-formant`. What stays here
// is the only part that is this wiki's: which metadata keys a tag path declares,
// and what a category URL looks like.

import { createTaxonomy, defaultHref } from 'wiki-formant/taxonomy';
import { getMetadataKeys } from '@/lib/tags';

export type {
  Control,
  FacetControlGroup,
  FacetFilters,
  SharedFacet,
} from 'wiki-formant/taxonomy';

// This wiki mounts its categories at the root, the shape `defaultHref` encodes.
export const taxonomy = createTaxonomy({
  getMetadataKeys: tagPath => getMetadataKeys(tagPath.split('/')),
  href: defaultHref,
});

export const {
  rankRelated,
  metadataRows,
} = taxonomy;
