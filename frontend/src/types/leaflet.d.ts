/// <reference types="leaflet" />

import 'leaflet';

declare module 'leaflet.markercluster' {
  export {};
}

declare module 'leaflet' {
  interface MarkerClusterGroupOptions extends LayerOptions {
    showCoverageOnHover?: boolean;
    maxClusterRadius?: number;
    iconCreateFunction?: (cluster: MarkerCluster) => DivIcon;
  }

  interface MarkerCluster {
    getChildCount(): number;
  }

  interface MarkerClusterGroup extends FeatureGroup {
    addLayer(layer: Layer): this;
  }

  namespace LeafletEvent {
    interface MarkerClusterClickEvent {
      layer: MarkerCluster;
    }
  }

  function markerClusterGroup(options?: MarkerClusterGroupOptions): MarkerClusterGroup;
}
