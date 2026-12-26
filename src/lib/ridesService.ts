import supabase, { upload207maFile, SUPABASE_BUCKET } from './supabase';

export { supabase, upload207maFile, SUPABASE_BUCKET };

export interface Ride {
  id: string;
  driver_id?: string | null;
  passenger_id?: string | null;
  status?: string;
  pickup_location?: string;
  dropoff_location?: string;
  price?: number | null;
  created_at?: string;
  [key: string]: unknown;
}

export type RideRecord = Ride;

export async function upsertProfile(profile: Record<string, unknown>) {
  const { data, error } = await supabase
    .from('profiles')
    .upsert(profile, { onConflict: 'id' })
    .select()
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getProfile(userId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function listProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function uploadDriverDocument(
  driverId: string,
  docType: string,
  file: File
) {
  const path = `drivers/${driverId}/${docType}-${Date.now()}-${file.name}`;
  const publicUrl = await upload207maFile(path, file);
  const { data, error } = await supabase
    .from('driver_documents')
    .insert({
      driver_id: driverId,
      doc_type: docType,
      file_url: publicUrl,
      storage_path: path,
    })
    .select()
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getDriverDocuments(driverId: string) {
  const { data, error } = await supabase
    .from('driver_documents')
    .select('*')
    .eq('driver_id', driverId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listDriverProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('role', 'driver')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listRides() {
  const { data, error } = await supabase
    .from('rides')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as Ride[];
}

export async function getRide(rideId: string) {
  const { data, error } = await supabase
    .from('rides')
    .select('*')
    .eq('id', rideId)
    .maybeSingle();
  if (error) throw error;
  return data as Ride | null;
}

export async function createRide(ride: Record<string, unknown>) {
  const { data, error } = await supabase
    .from('rides')
    .insert(ride)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data as Ride | null;
}

export async function updateRide(rideId: string, updates: Record<string, unknown>) {
  const { data, error } = await supabase
    .from('rides')
    .update(updates)
    .eq('id', rideId)
    .select()
    .maybeSingle();
  if (error) throw error;
  return data as Ride | null;
}

export async function deleteRide(rideId: string) {
  const { error } = await supabase
    .from('rides')
    .delete()
    .eq('id', rideId);
  if (error) throw error;
}

export function subscribeRidesRealtime(onChange: (payload: unknown) => void) {
  const channel = supabase
    .channel('rides-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'rides' },
      (payload) => onChange(payload)
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}

export async function getAdminConfig() {
  const { data, error } = await supabase
    .from('app_settings')
    .select('*')
    .eq('key', '207ma-admin-config')
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function upsertAdminConfig(config: Record<string, unknown>) {
  const { data, error } = await supabase
    .from('app_settings')
    .upsert(
      {
        key: '207ma-admin-config',
        value: config,
      },
      { onConflict: 'key' }
    )
    .select()
    .maybeSingle();
  if (error) throw error;
  return data;
}
