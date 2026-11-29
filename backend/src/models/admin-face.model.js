const { supabaseAdmin } = require('../config/supabase');
const AppError = require('../utils/AppError');

function checkError(error) {
  if (error) throw new AppError('Admin verification data is unavailable. Please try again.', 503);
}

async function getFactor(userId, includeTemplate = false) {
  const columns = includeTemplate ? 'version, enrolled_at, template' : 'version, enrolled_at';
  const { data, error } = await supabaseAdmin.from('admin_face_factors').select(columns)
    .eq('user_id', userId).maybeSingle();
  checkError(error);
  return data;
}

async function useCode(userId, digest, purpose, template = null) {
  const { data, error } = await supabaseAdmin.rpc('consume_admin_face_code', {
    p_user: userId, p_digest: digest, p_purpose: purpose, p_template: template,
  });
  checkError(error);
  return data;
}

async function replaceFace(userId, digest, template, expectedVersion) {
  const { data, error } = await supabaseAdmin.rpc('replace_admin_face', {
    p_user: userId, p_digest: digest, p_template: template, p_expected_version: expectedVersion,
  });
  checkError(error);
  return data;
}

async function hasValidCode(userId, digest, purpose, factorVersion = null) {
  let query = supabaseAdmin.from('admin_face_codes').select('purpose')
    .eq('user_id', userId).eq('digest', digest).eq('purpose', purpose)
    .gt('expires_at', new Date().toISOString());
  if (purpose === 'replace' && factorVersion) {
    query = query.eq('factor_version', factorVersion);
  }
  const { data, error } = await query.maybeSingle();
  checkError(error);
  return Boolean(data);
}

async function addCode(userId, digest, purpose, options = {}) {
  const { error } = await supabaseAdmin.from('admin_face_codes')
    .insert({ user_id: userId, digest, purpose, ...options });
  checkError(error);
}

async function ensureCode(userId, digest, purpose, options = {}) {
  const { error } = await supabaseAdmin.from('admin_face_codes')
    .upsert({ user_id: userId, digest, purpose, ...options }, { onConflict: 'user_id,digest' });
  checkError(error);
}

async function removeCode(userId, digest, purpose) {
  const { error } = await supabaseAdmin.from('admin_face_codes').delete()
    .eq('user_id', userId).eq('digest', digest).eq('purpose', purpose);
  checkError(error);
}

module.exports = { getFactor, hasValidCode, useCode, replaceFace, addCode, ensureCode, removeCode };
