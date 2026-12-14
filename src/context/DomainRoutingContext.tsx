import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_DOMAIN_MAPPINGS,
  PRIMARY_ROOT_DOMAIN,
  buildDefaultRuntimeConfig,
} from '../config/domains';
import {
  buildSafeDomainUrl,
  readClientSimulatedDomain,
  resolveDomainFromHostname,
  setClientSimulatedDomain,
} from '../utils/domainRouter';
import {
  exchangeSupabaseTokenForDomainSession,
  fetchResolvedDomain,
} from '../services/domainRoutingService';
import { getSupabaseClient } from '../services/supabaseClient';
import type {
  DomainEnvironment,
  DomainMappingRecord,
  ResolvedDomainContext,
} from '../types/domainRouting';

interface DomainRoutingContextValue {
  domainContext: ResolvedDomainContext;
  mappings: DomainMappingRecord[];
  environment: DomainEnvironment;
  primaryRootDomain: string;
  cookieDomain: string | null;
  isLoadingConfig: boolean;
  simulateDomain: (hostname: string | null) => void;
  refreshDomainConfig: () => Promise<void>;
  navigateToDomain: (targetHostname: string, path?: string) => void;
}

const DomainRoutingContext = createContext<DomainRoutingContextValue | null>(null);

function computeInitialContext(
  mappings: DomainMappingRecord[],
  simulatedHost: string | null
): ResolvedDomainContext {
  const rawHost = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
  const baseConfig = buildDefaultRuntimeConfig(rawHost);
  return resolveDomainFromHostname(rawHost, {
    config: { ...baseConfig, mappings },
    simulatedHostname: simulatedHost,
  });
}

export const DomainRoutingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [simulatedHost, setSimulatedHost] = useState<string | null>(() => readClientSimulatedDomain());
  const [mappings, setMappings] = useState<DomainMappingRecord[]>(DEFAULT_DOMAIN_MAPPINGS);
  const [environment, setEnvironment] = useState<DomainEnvironment>(
    () => buildDefaultRuntimeConfig(typeof window !== 'undefined' ? window.location.hostname : '').environment
  );
  const [primaryRootDomain, setPrimaryRootDomain] = useState<string>(PRIMARY_ROOT_DOMAIN);
  const [cookieDomain, setCookieDomain] = useState<string | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState<boolean>(true);

  const domainContext = useMemo(
    () => computeInitialContext(mappings, simulatedHost),
    [mappings, simulatedHost]
  );

  const refreshDomainConfig = useCallback(async () => {
    setIsLoadingConfig(true);
    try {
      const res = await fetchResolvedDomain();
      if (Array.isArray(res.mappings) && res.mappings.length > 0) {
        setMappings(res.mappings);
      }
      if (res.environment) setEnvironment(res.environment);
      if (res.primaryRootDomain) setPrimaryRootDomain(res.primaryRootDomain);
      setCookieDomain(res.cookieDomain ?? null);
    } catch {
      // Keep local canonical config if server is unreachable
    } finally {
      setIsLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    void refreshDomainConfig();
  }, [refreshDomainConfig, simulatedHost]);

  // Synchronize existing Supabase Auth session into cross-subdomain server cookie when Supabase is active
  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) return;
    let active = true;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const token = data?.session?.access_token;
        if (token) {
          void exchangeSupabaseTokenForDomainSession(token);
        }
      })
      .catch(() => {});

    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      if (session?.access_token) {
        void exchangeSupabaseTokenForDomainSession(session.access_token);
      }
    });

    return () => {
      active = false;
      subscription?.subscription?.unsubscribe();
    };
  }, []);

  // Sync browser document title cleanly per active operational subdomain
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (domainContext.resolutionStatus === 'matched' && domainContext.mapping) {
      document.title = `Javed Electronics — ${domainContext.mapping.label}`;
    } else if (domainContext.resolutionStatus === 'unknown_domain') {
      document.title = 'Domain Not Found (404) — Javed Electronics';
    }
  }, [domainContext]);

  const simulateDomain = useCallback((hostname: string | null) => {
    setClientSimulatedDomain(hostname);
    setSimulatedHost(hostname ? hostname.trim().toLowerCase() : null);
  }, []);

  const navigateToDomain = useCallback(
    (targetHostname: string, path = '/') => {
      if (domainContext.isSimulated || domainContext.resolutionStatus === 'dev_unified') {
        simulateDomain(targetHostname);
        return;
      }
      const safeUrl = buildSafeDomainUrl(targetHostname, {
        mappings,
        isDevUnified: false,
        path,
      });
      if (safeUrl && typeof window !== 'undefined') {
        window.location.assign(safeUrl);
      }
    },
    [domainContext.isSimulated, domainContext.resolutionStatus, mappings, simulateDomain]
  );

  const value = useMemo<DomainRoutingContextValue>(
    () => ({
      domainContext,
      mappings,
      environment,
      primaryRootDomain,
      cookieDomain,
      isLoadingConfig,
      simulateDomain,
      refreshDomainConfig,
      navigateToDomain,
    }),
    [
      domainContext,
      mappings,
      environment,
      primaryRootDomain,
      cookieDomain,
      isLoadingConfig,
      simulateDomain,
      refreshDomainConfig,
      navigateToDomain,
    ]
  );

  return <DomainRoutingContext.Provider value={value}>{children}</DomainRoutingContext.Provider>;
};

export function useDomainRouting(): DomainRoutingContextValue {
  const ctx = useContext(DomainRoutingContext);
  if (!ctx) {
    throw new Error('useDomainRouting must be used inside DomainRoutingProvider.');
  }
  return ctx;
}
