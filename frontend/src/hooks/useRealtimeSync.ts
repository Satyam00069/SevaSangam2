import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabaseClient } from '../services/supabaseClient';

/**
 * Subscribes to Supabase Realtime postgres_changes when configured,
 * invalidating relevant TanStack Query keys immediately on updates.
 */
export function useRealtimeSync(queryKeys: string[][], enabled = true) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled || !supabaseClient) return;

    const channel = supabaseClient
      .channel(`seva-sangam-sync-${queryKeys.map((k) => k.join('-')).join('_')}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'assistance_requests' },
        () => {
          queryKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'request_assignments' },
        () => {
          queryKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications' },
        () => {
          queryKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'resources' },
        () => {
          queryKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'volunteer_assignments' },
        () => {
          queryKeys.forEach((key) => queryClient.invalidateQueries({ queryKey: key }));
        }
      )
      .subscribe();

    return () => {
      supabaseClient?.removeChannel(channel);
    };
  }, [enabled, queryClient, JSON.stringify(queryKeys)]);
}
