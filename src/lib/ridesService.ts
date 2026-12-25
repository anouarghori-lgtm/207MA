import { supabase, upload207maFile, SUPABASE_BUCKET } from './supabase';

export { supabase, upload207maFile, SUPABASE_BUCKET };

export async function upsertProfile(profile: Record<string, unknown>) {
  const { data, error } = await supabase.from('profiles').upsert(profile).select().single();
  if (error) throw error;
  return data;
}

export async function getProfile(userId: string) {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).single();
  if (error) throw error;
  return data;
}

export async function uploadDriverDocument(driverId: string, docType: string, file: File) {
  const path = 'drivers/' + driverId + '/' + docType + '-' + Date.now() + '-' + file.name;
  const publicUrl = await upload207maFile(path, file);
  const { data, error } = await supabase.from('driver_documents').insert({ driver_id: driverId, doc_type: docType, file_url: publicUrl, storage_path: path }).select().single();
  if (error) throw error;
  return data;
}

export async function getDriverDocuments(driverId: string) {
  const { data, error } = await supabase.from('driver_documents').select('*').eq('driver_id', driverId).order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listDriverProfiles() {
  const { data, error } = await supabase.from('profiles').select('*').eq('role', 'driver').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listRides() {
  const { data, error } = await supabase.from('rides').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createRide(ride: Record<string, unknown>) {
  const { data, error } = await supabase.from('rides').insert(ride).select().single();
  if (error) throw error;
  return data;
}

export async function updateRide(rideId: string, updates: Record<string, unknown>) {
  const { data, error } = await supabase.from('rides').update(updates).eq('id', rideId).select().single();
  if (error) throw error;
  return data;
}

export async function deleteRide(rideId: string) {
  const { error } = await supabase.from('rides').delete().eq('id', rideId);
  if (error) throw error;
}

export async function sendRideOffer(offer: Record<string, unknown>) {
  const { data, error } = await supabase.from('ride_offers').insert(offer).select().single();
  if (error) throw error;
  return data;
}

export function subscribeRidesRealtime(onChange: () => void) {
  const channel = supabase.channel('207ma-rides-live').on('postgres_changes', { event: '*', schema: 'public', table: 'rides' }, onChange).on('postgres_changes', { event: '*', schema: 'public', table: 'ride_offers' }, onChange).subscribe();
  return () => { supabase.removeChannel(channel); };
}
