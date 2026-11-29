import React from 'react';
import { ExploreClient, type ExploreDestinationItem } from '../explore/ExploreClient';
import { loadStore, queryExploreDestinations } from '../server/store';

export const dynamic = 'force-dynamic';

export default function HomePage(): React.JSX.Element {
  const state = loadStore();
  const initialItems = queryExploreDestinations(state, {}) as ExploreDestinationItem[];
  return <ExploreClient initialItems={initialItems} />;
}
