import supabase, { upload207maFile, SUPABASE_BUCKET } from './supabase';

export { supabase, upload207maFile, SUPABASE_BUCKET };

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

export async function uploadDriverDocument(
  driverId: string,
  docType: string,
  file: File
) {
  const path = 'drivers/' + driverId + '/' + docType + '-' + Date.now() + '-' + file.name;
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
