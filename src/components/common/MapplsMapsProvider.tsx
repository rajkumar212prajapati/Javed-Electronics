import React, { createContext, useContext } from 'react';

export type MapplsSdkStatus = 'idle' | 'loading' | 'ready' | 'fallback';

interface MapplsMapsContextValue {
  apiKey: string;
  sdkStatus: MapplsSdkStatus;
  isNativeMapplsReady: boolean;
  zeroApiIndiaMode: boolean;
}

const MapplsMapsContext = createContext<MapplsMapsContextValue>({
  apiKey: '',
  sdkStatus: 'fallback',
  isNativeMapplsReady: false,
  zeroApiIndiaMode: true,
});

export const useMapplsSdk = () => useContext(MapplsMapsContext);

interface MapplsMapsProviderProps {
  children: React.ReactNode;
}

/**
 * Zero-API Open India Map Provider.
 * Runs Leaflet + OpenStreetMap India / Carto Voyager / Esri World Imagery tiles directly
 * with zero API key requirements, zero external SDK loading wait, and full India coverage.
 */
export const MapplsMapsProvider: React.FC<MapplsMapsProviderProps> = ({ children }) => {
  return (
    <MapplsMapsContext.Provider
      value={{
        apiKey: '',
        sdkStatus: 'fallback',
        isNativeMapplsReady: false,
        zeroApiIndiaMode: true,
      }}
    >
      {children}
    </MapplsMapsContext.Provider>
  );
};
