import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShieldCheck, FileText, Upload, Building2, UserRound, Clock3, CheckCircle2, AlertCircle, Copy, ExternalLink, RefreshCw, Send, Plus, X, LayoutDashboard, MailPlus, ClipboardCheck, Users, ScrollText, Package, ShieldAlert, Rocket, ChartNoAxesCombined, Settings2, Laptop, Smartphone, Pencil, Save, ChevronDown, Search, Check } from 'lucide-react';

const SUPABASE_URL = 'https://mapswtriwoxlscjdakpk.supabase.co';
const REST = `${SUPABASE_URL}/rest/v1`;
const STORAGE = `${SUPABASE_URL}/storage/v1`;
const ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1hcHN3dHJpd294bHNjamRha3BrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU2MDM4MDEsImV4cCI6MjEwMTE3OTgwMX0.jkQtVSMwjzkB9NI1txeuk-RTCrxAJX_RXEyNqcdoewY';
const BUCKET = 'nexastore-verification';
const MAX_FILE = 10 * 1024 * 1024;
const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

async function api(path, token, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      apikey: ANON_KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.body && !(options.body instanceof Blob || options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const message = data?.message || data?.msg || data?.error_description || data?.error || (typeof data === 'string' ? data : 'Request failed');
    throw new Error(String(message).slice(0, 260));
  }
  return data;
}

const selectRows = (table, query, token) => api(`${REST}/${table}?${query}`, token);
const insertRows = (table, body, token) => api(`${REST}/${table}`, token, { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(body) });
const updateRows = (table, query, body, token) => api(`${REST}/${table}?${query}`, token, { method: 'PATCH', body: JSON.stringify(body) });
const rpc = (name, args, token) => api(`${REST}/rpc/${name}`, token, { method: 'POST', body: JSON.stringify(args || {}) });

function statusTone(status) {
  if (status === 'verified' || status === 'active') return 'bg-emerald-50 text-emerald-700';
  if (status === 'rejected' || status === 'suspended') return 'bg-red-50 text-red-700';
  if (status === 'needs_more_info') return 'bg-amber-50 text-amber-800';
  if (status === 'in_review') return 'bg-blue-50 text-blue-700';
  return 'bg-gray-100 text-gray-600';
}
function niceStatus(status) {
  return String(status || 'not_started').replaceAll('_', ' ').replace(/\b\w/g, c => c.toUpperCase());
}
function safeName(name) {
  return String(name || 'evidence').normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(-100) || 'evidence';
}
function fileId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export default function DeveloperConsole({ session, profile, onOpenAuth, dark = false, showToast }) {
  const [loading, setLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const [reviewingId, setReviewingId] = useState('');
  const [statusBusyKey, setStatusBusyKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [developer, setDeveloper] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [memberships, setMemberships] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [evidence, setEvidence] = useState([]);
  const [subject, setSubject] = useState('individual');
  const [organizationId, setOrganizationId] = useState('');
  const [form, setForm] = useState({ legal_full_name: '', phone_number: '', country_code: '' });
  const [orgForm, setOrgForm] = useState({ legal_name: '', country_code: '', registration_status: 'unregistered', registration_number: '', registered_address: '' });
  const [representative, setRepresentative] = useState({ representative_full_name: '', representative_title: '' });
  const [files, setFiles] = useState({});
  const [adminQueue, setAdminQueue] = useState([]);
  const [adminEvidence, setAdminEvidence] = useState({});
  const [reviewNotes, setReviewNotes] = useState({});
  const [inviteForm, setInviteForm] = useState({ email: '', type: 'individual', organization_id: '', role: 'member' });
  const [createdInvite, setCreatedInvite] = useState(null);
  const [orgCreate, setOrgCreate] = useState({ display_name: '', legal_name: '', country_code: '' });
  const [adminOrganizations, setAdminOrganizations] = useState([]);
  const [adminDeveloperProfiles, setAdminDeveloperProfiles] = useState([]);
  const [adminAuditLogs, setAdminAuditLogs] = useState([]);
  const [accountReasons, setAccountReasons] = useState({});
  const [adminSection, setAdminSection] = useState('overview');
  const [developerSection, setDeveloperSection] = useState('applications');
  const [adminApplications, setAdminApplications] = useState([]);
  const [applicationReviewNotes, setApplicationReviewNotes] = useState({});
  const [applications, setApplications] = useState([]);
  const [releases, setReleases] = useState([]);
  const [builds, setBuilds] = useState([]);
  const [releaseAppId, setReleaseAppId] = useState('');
  const [applicationPickerOpen, setApplicationPickerOpen] = useState(false);
  const [applicationPickerSearch, setApplicationPickerSearch] = useState('');
  const [releaseForm, setReleaseForm] = useState({ version: '', release_notes: '', release_channel: 'internal' });
  const [releaseFormOpen, setReleaseFormOpen] = useState(false);
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [buildBusy, setBuildBusy] = useState(false);
  const buildUploadLock = useRef(false);
  const [validatingBuildId, setValidatingBuildId] = useState('');
  const [processingBuildId, setProcessingBuildId] = useState('');
  const [uploadRelease, setUploadRelease] = useState(null);
  const [buildUploadReleaseId, setBuildUploadReleaseId] = useState('');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadAppName, setUploadAppName] = useState('');
  const [uploadAppIcon, setUploadAppIcon] = useState(null);
  const [uploadAppIconPreview, setUploadAppIconPreview] = useState('');
  const [uploadSavingIdentity, setUploadSavingIdentity] = useState(false);
  const [applicationFormOpen, setApplicationFormOpen] = useState(false);
  const [editingApplicationId, setEditingApplicationId] = useState('');
  const [applicationForm, setApplicationForm] = useState({ name: '', tagline: '', description: '', category: 'Tools', website_url: '', support_email: '', platform_targets: ['windows'] });

  const panel = dark ? 'bg-white/[0.045] border-white/10' : 'bg-white border-[#eadfe1]';
  const heading = dark ? 'text-white' : 'text-[#2b1720]';
  const muted = dark ? 'text-slate-400' : 'text-[#75666a]';
  const field = `w-full rounded-xl border px-3.5 py-3 text-sm outline-none focus:ring-2 focus:ring-[#7A263A]/20 focus:border-[#7A263A] ${dark ? 'bg-[#111827] border-white/10 text-white placeholder:text-slate-500' : 'bg-white border-[#e5dadd] text-[#2b1720]'}`;
  const token = session;

  const load = useCallback(async () => {
    if (!token || !profile?.id) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const adminResult = await rpc('is_platform_admin', {}, token).catch(() => false);
      const admin = adminResult === true;
      setIsAdmin(admin);

      const [developerRows, memberRows, applicationRows] = await Promise.all([
        selectRows('developer_profiles', `user_id=eq.${profile.id}&select=*&limit=1`, token),
        selectRows('organization_members', `user_id=eq.${profile.id}&membership_status=eq.active&select=organization_id,membership_role,membership_status`, token).catch(() => []),
        selectRows('apps', `dev_id=eq.${profile.id}&select=id,name,tagline,description,category,version,workflow_status,platform_targets,website_url,support_email,created_at,updated_at,submitted_at&order=updated_at.desc`, token).catch(() => []),
      ]);
      const dev = developerRows?.[0] || null;
      setDeveloper(dev);
      setApplications(applicationRows || []);
      if (applicationRows?.length) {
        const appIds = applicationRows.map(a => a.id);
        const releaseRows = await selectRows('application_releases', `app_id=in.(${appIds.join(',')})&select=*&order=created_at.desc`, token).catch(() => []);
        setReleases(releaseRows || []);
        const releaseIds = (releaseRows || []).map(r => r.id);
        const buildRows = releaseIds.length ? await selectRows('application_builds', `release_id=in.(${releaseIds.join(',')})&select=*&order=uploaded_at.desc`, token).catch(() => []) : [];
        setBuilds(buildRows || []);
        if (!releaseAppId || !appIds.includes(releaseAppId)) setReleaseAppId(appIds[0]);
      } else { setReleases([]); setBuilds([]); setReleaseAppId(''); }
      setForm({
        legal_full_name: dev?.legal_full_name || '',
        phone_number: dev?.phone_number || '',
        country_code: dev?.country_code || '',
      });
      setMemberships(memberRows || []);

      const managerIds = (memberRows || []).filter(m => ['owner','manager'].includes(m.membership_role)).map(m => m.organization_id);
      const orgIds = [...new Set((memberRows || []).map(m => m.organization_id).filter(Boolean))];
      const [orgRows, personalVerificationRows, orgVerificationGroups] = await Promise.all([
        orgIds.length ? selectRows('developer_organizations', `id=in.(${orgIds.join(',')})&select=*`, token) : [],
        dev ? selectRows('developer_verifications', `developer_user_id=eq.${profile.id}&select=*&order=created_at.desc`, token) : [],
        Promise.all(orgIds.map(id => selectRows('developer_verifications', `organization_id=eq.${id}&select=*&order=created_at.desc`, token).catch(() => []))),
      ]);
      setOrganizations(orgRows || []);
      const ownVerifications = [...(personalVerificationRows || []), ...orgVerificationGroups.flat()];
      setVerifications(ownVerifications.sort((a,b) => new Date(b.created_at) - new Date(a.created_at)));
      const ownIds = ownVerifications.map(v => v.id);
      const ownEvidence = ownIds.length ? await selectRows('developer_verification_evidence', `verification_id=in.(${ownIds.join(',')})&select=*&order=created_at.desc`, token).catch(() => []) : [];
      setEvidence(ownEvidence || []);

      if (admin) {
        const [queue, orgs, developerRows, auditRows, applicationRows] = await Promise.all([
          selectRows('developer_verifications', 'verification_status=in.(pending,in_review,needs_more_info)&select=*&order=submitted_at.asc', token),
          selectRows('developer_organizations', 'select=id,display_name,legal_name,country_code,account_status,registration_status,registration_number,registered_address&order=created_at.desc', token),
          selectRows('developer_profiles', 'select=user_id,display_name,legal_full_name,country_code,account_status,created_at&order=created_at.desc', token),
          selectRows('developer_audit_logs', 'select=id,actor_id,event_type,subject_type,subject_id,metadata,occurred_at&order=occurred_at.desc&limit=25', token),
          selectRows('apps', 'select=id,dev_id,name,tagline,category,version,workflow_status,platform_targets,submitted_at,workflow_review_notes&workflow_status=in.(submitted,under_review)&order=submitted_at.asc', token),
        ]);
        setAdminQueue(queue || []);
        setAdminOrganizations(orgs || []);
        setAdminDeveloperProfiles(developerRows || []);
        setAdminAuditLogs(auditRows || []);
        setAdminApplications(applicationRows || []);
        const ids = (queue || []).map(v => v.id);
        const rows = ids.length ? await selectRows('developer_verification_evidence', `verification_id=in.(${ids.join(',')})&select=*&order=created_at.asc`, token).catch(() => []) : [];
        setAdminEvidence(Object.fromEntries(ids.map(id => [id, rows.filter(e => e.verification_id === id)])));
      }
    } catch (e) {
      setError(e.message || 'Could not load the Developer Console.');
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  }, [token, profile?.id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!token || !profile?.id || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const invite = params.get('developer_invite');
    if (!invite) return;
    let cancelled = false;
    (async () => {
      setBusy(true); setError('');
      try {
        await rpc('accept_developer_invitation', { p_invitation_token: invite }, token);
        if (!cancelled) {
          setNotice('Developer invitation accepted. Complete your profile and verification below.');
          const url = new URL(window.location.href);
          url.searchParams.delete('developer_invite');
          window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
          await load();
        }
      } catch (e) {
        if (!cancelled) setError(e.message || 'This invitation could not be accepted.');
      } finally { if (!cancelled) setBusy(false); }
    })();
    return () => { cancelled = true; };
  }, [token, profile?.id, load]);

  const activeOrganization = useMemo(() => organizations.find(o => o.id === organizationId) || organizations[0] || null, [organizations, organizationId]);
  const activeMembership = memberships.find(m => m.organization_id === activeOrganization?.id);
  const canManageActiveOrganization = ['owner','manager'].includes(activeMembership?.membership_role);
  useEffect(() => {
    if (!developer && organizations.length > 0 && subject === 'individual') setSubject('organization');
  }, [developer, organizations.length, subject]);
  useEffect(() => {
    if (activeOrganization) setOrgForm({
      legal_name: activeOrganization.legal_name || '',
      country_code: activeOrganization.country_code || '',
      registration_status: activeOrganization.registration_status || 'unregistered',
      registration_number: activeOrganization.registration_number || '',
      registered_address: activeOrganization.registered_address || '',
    });
  }, [activeOrganization?.id]);
  const currentVerification = useMemo(() => {
    const rows = verifications.filter(v => subject === 'individual'
      ? v.subject_type === 'individual'
      : v.subject_type === 'organization' && v.organization_id === (activeOrganization?.id || organizationId));
    return rows.find(v => ['pending','needs_more_info'].includes(v.verification_status)) || rows[0] || null;
  }, [verifications, subject, activeOrganization, organizationId]);
  const currentEvidence = evidence.filter(e => e.verification_id === currentVerification?.id);
  useEffect(() => {
    setRepresentative({ representative_full_name: currentVerification?.representative_full_name || '', representative_title: currentVerification?.representative_title || '' });
  }, [currentVerification?.id]);
  const canEditEvidence = !currentVerification || ['pending','needs_more_info'].includes(currentVerification.verification_status);

  const setField = (key, value) => setForm(old => ({ ...old, [key]: value }));
  const setOrgField = (key, value) => setOrgForm(old => ({ ...old, [key]: value }));

  const saveDeveloperDetails = async () => {
    if (!form.legal_full_name.trim() || !form.country_code.trim()) throw new Error('Legal full name and country are required.');
    await updateRows('developer_profiles', `user_id=eq.${profile.id}`, {
      legal_full_name: form.legal_full_name.trim(),
      phone_number: form.phone_number.trim() || null,
      country_code: form.country_code.trim().toUpperCase(),
    }, token);
  };

  const saveOrganizationDetails = async () => {
    if (!activeOrganization) throw new Error('Choose an organisation first.');
    if (!orgForm.legal_name.trim() || !orgForm.country_code.trim()) throw new Error('Organisation legal name and country are required.');
    await updateRows('developer_organizations', `id=eq.${activeOrganization.id}`, {
      legal_name: orgForm.legal_name.trim(),
      country_code: orgForm.country_code.trim().toUpperCase(),
      registration_status: orgForm.registration_status,
      registration_number: orgForm.registration_number.trim() || null,
      registered_address: orgForm.registered_address.trim() || null,
    }, token);
  };

  const uploadEvidence = async (verificationId, type, file) => {
    if (!ACCEPTED.includes(file.type)) throw new Error('Use a PDF, JPEG, PNG or WebP document.');
    if (file.size <= 0 || file.size > MAX_FILE) throw new Error('Each document must be between 1 byte and 10 MB.');
    const path = `${profile.id}/${verificationId}/${fileId()}_${safeName(file.name)}`;
    await api(`${STORAGE}/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, token, {
      method: 'POST',
      headers: { 'Content-Type': file.type, 'x-upsert': 'false' },
      body: file,
    });
    try {
      await insertRows('developer_verification_evidence', {
        verification_id: verificationId,
        uploaded_by: profile.id,
        evidence_type: type,
        object_path: path,
        original_filename: file.name.slice(0,255),
        content_type: file.type,
        size_bytes: file.size,
      }, token);
    } catch (e) {
      await api(`${STORAGE}/object/${BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`, token, { method: 'DELETE' }).catch(() => {});
      throw e;
    }
  };

  const submitVerification = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (subject === 'individual') {
        await saveDeveloperDetails();
      } else {
        await saveOrganizationDetails();
      }
      if (subject === 'organization' && (!representative.representative_full_name.trim() || !representative.representative_title.trim())) throw new Error('Enter the representative legal name and position.');
      let verificationId = currentVerification && ['pending','needs_more_info'].includes(currentVerification.verification_status)
        ? currentVerification.id : null;
      if (!verificationId) {
        const row = {
          subject_type: subject,
          developer_user_id: subject === 'individual' ? profile.id : null,
          organization_id: subject === 'organization' ? activeOrganization?.id : null,
          verification_status: 'pending',
          evidence_manifest: [],
          representative_full_name: subject === 'organization' ? representative.representative_full_name.trim() : null,
          representative_title: subject === 'organization' ? representative.representative_title.trim() : null,
        };
        const created = await insertRows('developer_verifications', row, token);
        verificationId = created?.[0]?.id;
        if (!verificationId) throw new Error('Could not create a verification request.');
      } else if (subject === 'organization') {
        await updateRows('developer_verifications', `id=eq.${verificationId}`, { representative_full_name: representative.representative_full_name.trim(), representative_title: representative.representative_title.trim() }, token);
      }
      const required = subject === 'individual'
        ? ['individual_identity']
        : ['representative_identity','authority_proof', ...(activeOrganization?.registration_status === 'registered' ? ['organisation_registration'] : [])];
      const existingTypes = new Set((currentEvidence || []).map(e => e.evidence_type));
      for (const type of required) {
        const file = files[type];
        if (file) {
          await uploadEvidence(verificationId, type, file);
          existingTypes.add(type);
        }
      }
      if (files.address_proof) await uploadEvidence(verificationId, 'address_proof', files.address_proof);
      const missing = required.filter(type => !existingTypes.has(type));
      if (missing.length) throw new Error('Missing required evidence: ' + missing.map(t => t.replaceAll('_',' ')).join(', '));
      await rpc('submit_developer_verification', { p_verification_id: verificationId }, token);
      setFiles({});
      setNotice('Your verification request has been submitted for NexaPulse review.');
      await load();
    } catch (e) {
      setError(e.message || 'Could not submit verification.');
      await load();
    } finally { setBusy(false); }
  };

  const startNewApplication = () => {
    setEditingApplicationId('');
    setApplicationForm({ name: '', tagline: '', description: '', category: 'Tools', website_url: '', support_email: '', platform_targets: ['windows'] });
    setApplicationFormOpen(true);
    setError(''); setNotice('');
  };

  const editApplication = (app) => {
    if (app.workflow_status !== 'draft') return;
    setEditingApplicationId(app.id);
    setApplicationForm({ name: app.name || '', tagline: app.tagline || '', description: app.description || '', category: app.category || 'Tools', website_url: app.website_url || '', support_email: app.support_email || '', platform_targets: app.platform_targets || ['windows'] });
    setApplicationFormOpen(true);
    setError(''); setNotice('');
  };

  const toggleApplicationPlatform = (platform) => setApplicationForm(old => ({ ...old, platform_targets: old.platform_targets.includes(platform) ? old.platform_targets.filter(p => p !== platform) : [...old.platform_targets, platform] }));

  const saveApplicationDraft = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      const args = { p_name: applicationForm.name, p_tagline: applicationForm.tagline, p_description: applicationForm.description, p_category: applicationForm.category, p_website_url: applicationForm.website_url || null, p_support_email: applicationForm.support_email || null, p_platform_targets: applicationForm.platform_targets };
      if (editingApplicationId) {
        await rpc('update_developer_application', { p_app_id: editingApplicationId, ...args }, token);
        setNotice('Application draft saved.');
      } else {
        await rpc('create_developer_application', args, token);
        setNotice('Application draft created.');
      }
      setApplicationFormOpen(false); setEditingApplicationId('');
      await load();
    } catch (e) { setError(e.message || 'Could not save the application draft.'); }
    finally { setBusy(false); }
  };

  const submitApplication = async (app) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await rpc('submit_developer_application', { p_app_id: app.id }, token);
      setNotice(`${app.name} was submitted to NexaPulse for review.`);
      await load();
    } catch (e) { setError(e.message || 'Could not submit this application.'); }
    finally { setBusy(false); }
  };

  const createRelease = async () => {
    const app = applications.find(a => a.id === releaseAppId);
    if (!app) { setError('Choose an application first.'); return; }
    setReleaseBusy(true); setError(''); setNotice('');
    try {
      await rpc('create_application_release', { p_app_id: app.id, p_version: releaseForm.version.trim(), p_release_notes: releaseForm.release_notes, p_release_channel: releaseForm.release_channel }, token);
      setReleaseForm({ version: '', release_notes: '', release_channel: 'internal' }); setReleaseFormOpen(false);
      setNotice(`Release ${releaseForm.version.trim()} created for ${app.name}.`);
      await load();
    } catch (e) { setError(e.message || 'Could not create the release.'); }
    finally { setReleaseBusy(false); }
  };

  const openBuildUpload = (release) => {
    const app = applications.find(a => a.id === release.app_id);
    if (!app) { setError('Application not found.'); return; }
    setUploadRelease(release); setUploadFile(null); setUploadAppName(app.name || ''); setUploadAppIcon(null); setUploadAppIconPreview(app.logo_url || ''); setError(''); setNotice('');
  };

  const closeBuildUpload = () => { if (buildBusy || uploadSavingIdentity) return; setUploadRelease(null); setUploadFile(null); setUploadAppIcon(null); setUploadAppIconPreview(''); };

  const saveUploadApplicationIdentity = async () => {
    const app = uploadRelease && applications.find(a => a.id === uploadRelease.app_id);
    if (!app || !uploadAppName.trim()) throw new Error('Application name is required.');
    setUploadSavingIdentity(true); setError('');
    try {
      if (app.workflow_status !== 'draft' && uploadAppName.trim() !== app.name) throw new Error('Application name can only be changed while its application record is a draft.');
      if (app.workflow_status === 'draft' && uploadAppName.trim() !== app.name) {
        await rpc('update_developer_application', { p_app_id: app.id, p_name: uploadAppName.trim(), p_tagline: app.tagline || '', p_description: app.description || '', p_category: app.category || 'Tools', p_website_url: app.website_url || null, p_support_email: app.support_email || null, p_platform_targets: app.platform_targets || ['windows'] }, token);
      }
      if (uploadAppIcon) {
        if (!['image/png','image/jpeg','image/webp'].includes(uploadAppIcon.type) || uploadAppIcon.size > 5*1024*1024) throw new Error('Choose a PNG, JPEG or WebP icon under 5 MB.');
        const ext = uploadAppIcon.type === 'image/png' ? 'png' : uploadAppIcon.type === 'image/webp' ? 'webp' : 'jpg';
        const path = `${profile.id}/${app.id}/icon_${crypto.randomUUID()}.${ext}`;
        await api(`${STORAGE}/object/nexastore-logos/${path.split('/').map(encodeURIComponent).join('/')}`, token, { method:'POST', headers:{'Content-Type':uploadAppIcon.type,'x-upsert':'false'}, body:uploadAppIcon });
        const logoUrl = `${STORAGE}/object/public/nexastore-logos/${path.split('/').map(encodeURIComponent).join('/')}`;
        await rpc('update_developer_application_logo', { p_app_id: app.id, p_logo_url: logoUrl }, token);
      }
      setNotice('Application identity updated.'); await load();
      setUploadAppIcon(null);
      const updated = await selectRows('apps', `id=eq.${app.id}&select=logo_url,name`, token).catch(()=>[]);
      if (updated[0]) { setUploadAppName(updated[0].name || uploadAppName); setUploadAppIconPreview(updated[0].logo_url || ''); }
    } finally { setUploadSavingIdentity(false); }
  };

  const uploadBuild = async (file, release) => {
    if (!file || !release) return;
    const app = applications.find(a => a.id === release.app_id);
    if (!app) throw new Error('Application not found.');
    const extension = (file.name.split('.').pop() || '').toLowerCase();
    const formats = {
      exe: ['windows','exe'], msi: ['windows','msi'], msix: ['windows','msix'],
      deb: ['linux','deb'], rpm: ['linux','rpm'], appimage: ['linux','appimage'],
      apk: ['android','apk'], aab: ['android','aab'],
    };
    const target = formats[extension];
    if (!target) throw new Error('Unsupported package format. Supported: EXE, MSI, MSIX, DEB, RPM, AppImage, APK and AAB.');
    if (!(app.platform_targets || []).includes(target[0])) throw new Error(`This application does not target ${target[0]}.`);
    if (buildUploadLock.current) return;
    buildUploadLock.current = true;
    setBuildBusy(true); setError(''); setNotice('');
    let storagePath = '';
    try {
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
      const sha256 = Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2,'0')).join('');
      const safeFilename = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'_').slice(-150) || 'package.' + extension;
      storagePath = `${profile.id}/${app.id}/${release.id}/${crypto.randomUUID()}_${safeFilename}`;
      await api(`${STORAGE}/object/nexastore-builds/${storagePath.split('/').map(encodeURIComponent).join('/')}`, token, {
        method: 'POST', headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' }, body: file,
      });
      await insertRows('application_builds', {
        app_id: app.id, release_id: release.id, platform: target[0], package_format: target[1],
        architecture: 'universal', original_filename: file.name.slice(0,255), storage_path: storagePath,
        content_type: file.type || 'application/octet-stream', size_bytes: file.size, sha256, uploaded_by: profile.id,
        processing_status: 'pending_validation',
      }, token);
      setNotice(`${file.name} uploaded. Integrity hash recorded; package validation is pending.`);
      await load();
    } catch (e) {
      if (storagePath) await api(`${STORAGE}/object/nexastore-builds/${storagePath.split('/').map(encodeURIComponent).join('/')}`, token, { method: 'DELETE' }).catch(() => {});
      if (String(e.message || '').includes('application_builds_release_platform_sha256_key')) {
        throw new Error('This exact package has already been uploaded for this release and platform.');
      }
      throw e;
    } finally { buildUploadLock.current = false; setBuildBusy(false); }
  };

  const validateBuild = async (build) => {
    if (!build?.id || build.processing_status !== 'pending_validation') return;
    setValidatingBuildId(build.id); setError(''); setNotice('');
    try {
      const result = await api(`${SUPABASE_URL}/functions/v1/validate-build`, token, {
        method: 'POST', body: JSON.stringify({ build_id: build.id }),
      });
      setNotice(result.processing_status === 'validated'
        ? `${build.original_filename} passed package validation.`
        : `${build.original_filename} failed package validation. Review the report below.`);
      await load();
    } catch (e) {
      setError(e.message || 'Package validation could not be completed.');
    } finally { setValidatingBuildId(''); }
  };

  const processBuild = async (build) => {
    if (!build?.id || build.processing_status !== 'validated' || build.processing_report?.metadata_extraction?.completed_at) return;
    setProcessingBuildId(build.id); setError(''); setNotice('');
    try {
      const result = await api(`${SUPABASE_URL}/functions/v1/process-build`, token, {
        method: 'POST', body: JSON.stringify({ build_id: build.id, format: build.package_format }),
      });
      setNotice(result.already_processed
        ? `${build.original_filename} already has extracted package metadata.`
        : `Metadata extracted from ${build.original_filename}. Security scanning is not yet connected; the package remains private.`);
      await load();
    } catch (e) {
      setError(e.message || 'Package metadata processing could not be completed.');
    } finally { setProcessingBuildId(''); }
  };

  const submitRelease = async (release) => {
    setReleaseBusy(true); setError(''); setNotice('');
    try {
      await rpc('submit_application_release', { p_release_id: release.id }, token);
      setNotice(`Release ${release.version} submitted for NexaPulse review.`);
      await load();
    } catch (e) { setError(e.message || 'Could not submit the release.'); }
    finally { setReleaseBusy(false); }
  };

  const createOrganization = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (!orgCreate.display_name.trim() || !orgCreate.legal_name.trim() || !orgCreate.country_code.trim()) {
        throw new Error('Display name, legal name and country are required.');
      }
      await rpc('create_developer_organization', {
        p_display_name: orgCreate.display_name.trim(),
        p_legal_name: orgCreate.legal_name.trim(),
        p_website_url: null,
        p_country_code: orgCreate.country_code.trim().toUpperCase(),
      }, token);
      setOrgCreate({ display_name: '', legal_name: '', country_code: '' });
      setNotice('Organisation created. You can now complete its verification.');
      await load();
    } catch (e) { setError(e.message || 'Could not create organisation.'); }
    finally { setBusy(false); }
  };

  const createInvitation = async () => {
    setBusy(true); setError(''); setCreatedInvite(null);
    try {
      if (!inviteForm.email.trim()) throw new Error('Enter the invitee email address.');
      if (inviteForm.type === 'organization_member' && !inviteForm.organization_id) throw new Error('Choose an organisation.');
      const result = await rpc('create_developer_invitation', {
        p_invitee_email: inviteForm.email.trim(),
        p_invitation_type: inviteForm.type,
        p_organization_id: inviteForm.type === 'organization_member' ? inviteForm.organization_id : null,
        p_organization_role: inviteForm.type === 'organization_member' ? inviteForm.role : null,
        p_expires_in_hours: 168,
      }, token);
      const row = Array.isArray(result) ? result[0] : result;
      if (!row?.invitation_token) throw new Error('Invitation created but no one-time token was returned.');
      const url = `${window.location.origin}/?developer_invite=${encodeURIComponent(row.invitation_token)}`;
      setCreatedInvite({ url, expires_at: row.expires_at, email: inviteForm.email.trim() });
      setInviteForm(old => ({ ...old, email: '' }));
      await load();
    } catch (e) { setError(e.message || 'Could not create invitation.'); }
    finally { setBusy(false); }
  };

  const setAccountStatus = async (subjectType, subjectId, status) => {
    const key = `${subjectType}:${subjectId}`;
    const reason = (accountReasons[key] || '').trim();
    if (!reason) {
      setError('Enter a reason before changing an account status.');
      return;
    }
    setBusy(true); setStatusBusyKey(key); setError(''); setNotice('');
    try {
      await rpc('set_developer_account_status', {
        p_subject_type: subjectType,
        p_subject_id: subjectId,
        p_status: status,
        p_reason: reason,
      }, token);
      setNotice(`${subjectType === 'individual' ? 'Developer' : 'Organisation'} account ${status === 'suspended' ? 'suspended' : 'reactivated'}.`);
      setAccountReasons(old => ({ ...old, [key]: '' }));
      await load();
    } catch (e) {
      setError(e.message || 'Could not change account status.');
    } finally { setBusy(false); setStatusBusyKey(''); }
  };

  const reviewApplication = async (app, decision) => {
    setBusy(true); setReviewingId(app.id + ':' + decision); setError(''); setNotice('');
    try {
      await rpc('review_developer_application', { p_app_id: app.id, p_decision: decision, p_reviewer_notes: applicationReviewNotes[app.id] || null }, token);
      setNotice(app.name + ' marked ' + niceStatus(decision).toLowerCase() + '.');
      await load();
    } catch (e) { setError(e.message || 'Could not update application review status.'); }
    finally { setBusy(false); setReviewingId(''); }
  };

  const review = async (item, decision) => {
    setBusy(true); setReviewingId(`${item.id}:${decision}`); setError('');
    try {
      await rpc('review_developer_verification', {
        p_verification_id: item.id,
        p_decision: decision,
        p_reviewer_notes: reviewNotes[item.id] || null,
      }, token);
      setNotice(`Verification marked ${niceStatus(decision).toLowerCase()}.`);
      await load();
    } catch (e) { setError(e.message || 'Could not update verification.'); }
    finally { setBusy(false); setReviewingId(''); }
  };

  const copyInvitationLink = async (url) => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser. Copy the link manually.');
      await navigator.clipboard.writeText(url);
      setCopyStatus('Invitation link copied.');
    } catch (e) { setCopyStatus(e.message || 'Could not copy the invitation link.'); }
  };

  const openEvidence = async (item) => {
    const popup = window.open('', '_blank');
    if (!popup) { setError('Your browser blocked the document tab. Allow pop-ups for NexaStore and try again.'); return; }
    popup.document.title = 'Opening verification evidence…';
    popup.document.body.textContent = 'Loading secure document…';
    try {
      const path = item.object_path.split('/').map(encodeURIComponent).join('/');
      const response = await fetch(`${STORAGE}/object/authenticated/${BUCKET}/${path}`, {
        headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Evidence file could not be opened.');
      const blobUrl = URL.createObjectURL(await response.blob());
      popup.location.href = blobUrl;
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (e) { popup.close(); setError(e.message || 'Could not open evidence.'); }
  };

  if (!session || !profile?.id) {
    return <div className={`max-w-3xl mx-auto p-6 rounded-2xl border ${panel}`}><h2 className={`text-xl font-bold ${heading}`}>Developer Console</h2><p className={`text-sm mt-2 ${muted}`}>Sign in to access developer tools and invitations.</p><button onClick={onOpenAuth} className="mt-4 rounded-xl bg-[#7A263A] text-white px-4 py-2.5 text-sm font-semibold">Sign in</button></div>;
  }

  if (loading && !hasLoaded) return <div className={`max-w-5xl mx-auto p-6 ${muted}`}><div className="flex items-center gap-2"><RefreshCw size={16} className="animate-spin"/> Loading Developer Console…</div></div>;

  return (
    <div className="max-w-5xl mx-auto px-4 md:px-0 py-5 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[.12em] text-[#7A263A]">NexaStore · NexaPulse</p><h1 className={`text-2xl md:text-3xl font-bold mt-1 ${heading}`}>Developer Console</h1><p className={`text-sm mt-2 ${muted}`}>Developer identity, organisation verification and publishing eligibility.</p></div>
        <button onClick={load} className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold ${panel} ${heading}`}><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/> {loading ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      {error && <div className="rounded-xl border border-red-200 bg-red-50 text-red-800 px-4 py-3 text-sm flex gap-2"><AlertCircle size={17} className="shrink-0 mt-0.5"/>{error}</div>}
      {notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 px-4 py-3 text-sm flex gap-2"><CheckCircle2 size={17} className="shrink-0 mt-0.5"/>{notice}</div>}

      {isAdmin && (
        <section className="rounded-2xl border p-4 md:p-5">
          <div className="grid lg:grid-cols-[230px_minmax(0,1fr)] gap-5">
            <aside className="rounded-xl p-3 h-fit lg:sticky lg:top-5 bg-[#faf6f6]">
              <div className="flex items-center gap-2 px-2 pb-3 border-b border-current/10"><ShieldCheck size={19} className="text-[#7A263A]"/><div><p className="text-sm font-bold text-[#2b1720]">Administration</p><p className="text-[11px] text-[#75666a]">NexaStore control centre</p></div></div>
              <nav className="mt-3 space-y-1" aria-label="Administration sections">
                {[{id:'overview',label:'Overview',Icon:LayoutDashboard},{id:'invitations',label:'Developer invitations',Icon:MailPlus},{id:'reviews',label:'Verification review',Icon:ClipboardCheck,count:adminQueue.length},{id:'application-review',label:'Application review',Icon:Package,count:adminApplications.length},{id:'developers',label:'Developer accounts',Icon:Users,count:adminDeveloperProfiles.length},{id:'organisations',label:'Organisations',Icon:Building2,count:adminOrganizations.length},{id:'audit',label:'Audit activity',Icon:ScrollText}].map(item => <button key={item.id} onClick={()=>setAdminSection(item.id)} className={'w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium '+(adminSection===item.id?'bg-[#7A263A] text-white':'text-[#59474d] hover:bg-[#f0e5e7]')}><item.Icon size={16}/><span className="flex-1">{item.label}</span>{item.count!==undefined&&<span className="text-[11px] opacity-75">{item.count}</span>}</button>)}
              </nav>
              <div className="border-t border-current/10 mt-4 pt-3"><p className="px-2 mb-2 text-[10px] font-bold uppercase tracking-wider text-[#75666a]">Coming later</p>
                {[{label:'Application management',Icon:Package},{label:'Security centre',Icon:ShieldAlert},{label:'Publishing & releases',Icon:Rocket},{label:'Distribution & updates',Icon:Settings2},{label:'Analytics',Icon:ChartNoAxesCombined},{label:'Publishing policies',Icon:ClipboardCheck},{label:'Admin settings',Icon:Settings2}].map(item=><div key={item.label} className="flex items-center gap-2.5 px-3 py-2 text-[12px] text-[#75666a] opacity-65"><item.Icon size={15}/><span className="flex-1">{item.label}</span><span className="text-[9px] border border-current/20 rounded px-1.5 py-0.5">Later</span></div>)}
              </div>
            </aside>
            <div className="min-w-0 space-y-5">
              <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.1em] text-[#7A263A]">NexaPulse · Platform administration</p><h2 className="text-xl font-bold mt-1 text-[#2b1720]">{({overview:'Overview',invitations:'Developer invitations',reviews:'Verification review',developers:'Developer accounts',organisations:'Organisations',audit:'Audit activity','application-review':'Application review'})[adminSection]}</h2></div><span className="text-xs rounded-full px-2.5 py-1 bg-[#F4E9EB] text-[#7A263A]">Administrator</span></div>
              {adminSection==='overview' && <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">{[{label:'Developer accounts',value:adminDeveloperProfiles.length,Icon:Users},{label:'Organisations',value:adminOrganizations.length,Icon:Building2},{label:'Pending reviews',value:adminQueue.length,Icon:ClipboardCheck},{label:'Recent audit events',value:adminAuditLogs.length,Icon:ScrollText}].map(item=><div key={item.label} className="rounded-xl border border-[#eadfe1] bg-white p-4"><div className="flex items-center justify-between"><span className="text-xs text-[#75666a]">{item.label}</span><item.Icon size={17} className="text-[#7A263A]"/></div><p className="text-2xl font-bold mt-2 text-[#2b1720]">{item.value}</p></div>)}</div>}
              <div className="flex justify-end"><button onClick={load} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold"><RefreshCw size={15} className={loading ? 'animate-spin' : ''}/> {loading ? 'Refreshing…' : 'Refresh data'}</button></div>
          <div style={{display:adminSection==='application-review' ? 'block' : 'none'}} className="border-t border-current/10 pt-4 space-y-3">
            <h3 className={`font-semibold ${heading}`}>Application review queue <span className={`text-xs font-normal ${muted}`}>({adminApplications.length})</span></h3>
            {adminApplications.length===0 && <p className={`text-sm ${muted}`}>No applications are waiting for review.</p>}
            {adminApplications.map(app=><div key={app.id} className={`rounded-xl border p-4 space-y-3 ${dark?'border-white/10':'border-[#eadfe1]'}`}>
              <div className="flex flex-wrap items-center justify-between gap-2"><div><p className={`font-semibold ${heading}`}>{app.name}</p><p className={`text-xs mt-1 ${muted}`}>{app.category} · Version {app.version} · {(app.platform_targets||[]).map(p=>p.toUpperCase()).join(', ')}</p><p className={`text-xs mt-1 ${muted}`}>{app.tagline}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] ${statusTone(app.workflow_status)}`}>{niceStatus(app.workflow_status)}</span></div>
              <p className={`text-xs ${muted}`}>Developer account: {app.dev_id} · Submitted {app.submitted_at ? new Date(app.submitted_at).toLocaleString() : 'date unavailable'}</p>
              <textarea className={field} rows={2} value={applicationReviewNotes[app.id]||''} onChange={e=>setApplicationReviewNotes(old=>({...old,[app.id]:e.target.value}))} placeholder="Reviewer notes (optional)"/>
              <div className="flex flex-wrap gap-2">{app.workflow_status==='submitted' && <button disabled={busy} onClick={()=>reviewApplication(app,'under_review')} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">{reviewingId===app.id+':under_review'?'Updating…':'Start review'}</button>}<button disabled={busy} onClick={()=>reviewApplication(app,'published')} className="rounded-lg bg-emerald-700 text-white px-3 py-2 text-xs font-semibold disabled:opacity-50">{reviewingId===app.id+':published'?'Publishing…':'Approve & publish'}</button><button disabled={busy} onClick={()=>reviewApplication(app,'rejected')} className="rounded-lg bg-red-50 text-red-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">{reviewingId===app.id+':rejected'?'Rejecting…':'Reject'}</button></div>
            </div>)}
          </div>
          <div className="grid md:grid-cols-2 gap-5">
            <div style={{display:adminSection==="invitations" ? "block" : "none"}} className="space-y-3">
              <h3 className={`font-semibold ${heading}`}>Create developer invitation</h3>
              <input className={field} type="email" placeholder="Developer email address" value={inviteForm.email} onChange={e => setInviteForm(o => ({...o,email:e.target.value}))}/>
              <select className={field} value={inviteForm.type} onChange={e => setInviteForm(o => ({...o,type:e.target.value}))}>
                <option value="individual">Individual developer</option><option value="organization_member">Organisation member</option>
              </select>
              {inviteForm.type === 'organization_member' && <>
                <select className={field} value={inviteForm.organization_id} onChange={e => setInviteForm(o => ({...o,organization_id:e.target.value}))}>
                  <option value="">Choose organisation</option>{adminOrganizations.map(o => <option key={o.id} value={o.id}>{o.display_name} · {o.legal_name}</option>)}
                </select>
                <select className={field} value={inviteForm.role} onChange={e => setInviteForm(o => ({...o,role:e.target.value}))}>
                  <option value="owner">Owner</option><option value="manager">Manager</option><option value="member">Member</option>
                </select>
              </>}
              <button disabled={busy} onClick={createInvitation} className="inline-flex items-center gap-2 rounded-xl bg-[#7A263A] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy ? <RefreshCw size={15} className="animate-spin"/> : <Send size={15}/>} {busy ? 'Creating invitation…' : 'Create invitation'}</button>
              {createdInvite && <div className="rounded-xl bg-[#F4E9EB] p-3 text-sm text-[#4b202d] space-y-2"><p className="font-semibold">Invitation created for {createdInvite.email}</p><p className="text-xs">Expires: {new Date(createdInvite.expires_at).toLocaleString()}</p><div className="break-all text-xs">{createdInvite.url}</div><button onClick={() => copyInvitationLink(createdInvite.url)} className="inline-flex items-center gap-2 font-semibold"><Copy size={14}/> Copy invitation link</button>{copyStatus && <p role="status" className="text-xs font-medium">{copyStatus}</p>}</div>}
            </div>
            <div style={{display:adminSection==="organisations" ? "block" : "none"}} className="space-y-3">
              <h3 className={`font-semibold ${heading}`}>Create organisation record</h3>
              <input className={field} placeholder="Public organisation name" value={orgCreate.display_name} onChange={e => setOrgCreate(o => ({...o,display_name:e.target.value}))}/>
              <input className={field} placeholder="Registered legal name" value={orgCreate.legal_name} onChange={e => setOrgCreate(o => ({...o,legal_name:e.target.value}))}/>
              <input className={field} maxLength={2} placeholder="Country code (e.g. US, GB)" value={orgCreate.country_code} onChange={e => setOrgCreate(o => ({...o,country_code:e.target.value.toUpperCase()}))}/>
              <button disabled={busy} onClick={createOrganization} className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy ? <RefreshCw size={15} className="animate-spin"/> : <Plus size={15}/>} {busy ? 'Creating organisation…' : 'Create organisation'}</button>
              <p className={`text-xs leading-relaxed ${muted}`}>Create the organisation record first, then issue an Owner invitation from the invitation form.</p>
            </div>
          </div>
          <div style={{display:adminSection==="reviews" ? "block" : "none"}} className="border-t border-current/10 pt-4 space-y-3">
            <h3 className={`font-semibold ${heading}`}>Verification review queue <span className={`text-xs font-normal ${muted}`}>({adminQueue.length})</span></h3>
            {adminQueue.length === 0 && <p className={`text-sm ${muted}`}>No verification requests are waiting for review.</p>}
            {adminQueue.map(item => {
              const docs = adminEvidence[item.id] || [];
              const org = adminOrganizations.find(o => o.id === item.organization_id);
              const applicant = item.subject_type === 'individual'
                ? adminDeveloperProfiles.find(p => p.user_id === item.developer_user_id)
                : null;
              return <div key={item.id} className={`rounded-xl border p-4 space-y-3 ${dark ? 'border-white/10' : 'border-[#eadfe1]'}`}>
                <div className="flex flex-wrap items-center gap-2"><span className={`font-semibold ${heading}`}>{item.subject_type === 'individual' ? (applicant?.legal_full_name || applicant?.display_name || 'Individual developer') : (org?.display_name || 'Organisation')}</span>{item.subject_type === 'organization' && <span className={`text-xs ${muted}`}>{org?.legal_name || ''} · {org?.country_code || 'Country not supplied'} · {org?.registration_status === 'registered' ? 'Registered' : 'Unregistered studio'} · {item.representative_full_name || 'Representative not supplied'}{item.representative_title ? ` · ${item.representative_title}` : ''}</span>}{item.subject_type === 'individual' && <span className={`text-xs ${muted}`}>{applicant?.country_code || 'Country not supplied'} · {applicant?.display_name || ''}</span>}<span className={`text-xs px-2.5 py-1 rounded-full ${statusTone(item.verification_status)}`}>{niceStatus(item.verification_status)}</span><span className={`text-xs ml-auto ${muted}`}>{new Date(item.submitted_at).toLocaleDateString()}</span></div>
                <div className="flex flex-wrap gap-2">{docs.map(doc => <button key={doc.id} onClick={() => openEvidence(doc)} className="inline-flex items-center gap-2 text-xs rounded-lg border px-3 py-2"><FileText size={14}/>{doc.evidence_type.replaceAll('_',' ')}<ExternalLink size={12}/></button>)}</div>
                <textarea className={field} rows={2} placeholder="Reviewer notes (optional)" value={reviewNotes[item.id] || ''} onChange={e => setReviewNotes(o => ({...o,[item.id]:e.target.value}))}/>
                <div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => review(item,'verified')} className="rounded-lg bg-emerald-700 text-white px-3 py-2 text-xs font-semibold disabled:opacity-50">{reviewingId===`${item.id}:verified` ? 'Verifying…' : 'Verify'}</button><button disabled={busy} onClick={() => review(item,'needs_more_info')} className="rounded-lg bg-amber-100 text-amber-900 px-3 py-2 text-xs font-semibold disabled:opacity-50">{reviewingId===`${item.id}:needs_more_info` ? 'Submitting…' : 'Request more information'}</button><button disabled={busy} onClick={() => review(item,'rejected')} className="rounded-lg bg-red-50 text-red-700 px-3 py-2 text-xs font-semibold disabled:opacity-50">{reviewingId===`${item.id}:rejected` ? 'Rejecting…' : 'Reject'}</button></div>
              </div>;
            })}
          </div>
          <div style={{display:adminSection==="developers" ? "block" : "none"}} className="border-t border-current/10 pt-4 space-y-3">
            <h3 className={`font-semibold ${heading}`}>Developer accounts <span className={`text-xs font-normal ${muted}`}>({adminDeveloperProfiles.length})</span></h3>
            {adminDeveloperProfiles.length === 0 && <p className={`text-sm ${muted}`}>No individual developer accounts yet.</p>}
            <div className="grid md:grid-cols-2 gap-2">
              {adminDeveloperProfiles.map(developerAccount => {
                const key = `individual:${developerAccount.user_id}`;
                return <div key={developerAccount.user_id} className={`rounded-xl border p-3 space-y-2 ${dark ? 'border-white/10' : 'border-[#eadfe1]'}`}>
                  <div className="flex items-start justify-between gap-2"><div><p className={`text-sm font-semibold ${heading}`}>{developerAccount.legal_full_name || developerAccount.display_name}</p><p className={`text-xs mt-1 ${muted}`}>{developerAccount.display_name} · {developerAccount.country_code || 'Country not supplied'}</p></div><span className={`text-[11px] rounded-full px-2 py-1 ${statusTone(developerAccount.account_status)}`}>{niceStatus(developerAccount.account_status)}</span></div>
                  {['active','suspended'].includes(developerAccount.account_status) && <><input className={field} value={accountReasons[key] || ''} onChange={e=>setAccountReasons(old=>({...old,[key]:e.target.value}))} placeholder="Reason for status change"/><button disabled={busy || !(accountReasons[key] || '').trim()} onClick={()=>setAccountStatus('individual',developerAccount.user_id,developerAccount.account_status==='suspended'?'active':'suspended')} className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${developerAccount.account_status==='suspended'?'bg-emerald-700 text-white':'bg-red-50 text-red-700'}`}>{statusBusyKey===key ? 'Updating…' : developerAccount.account_status==='suspended'?'Reactivate account':'Suspend account'}</button></>}
                </div>;
              })}
            </div>
          </div>
          <div style={{display:adminSection==="organisations" ? "block" : "none"}} className="border-t border-current/10 pt-4 space-y-3">
            <h3 className={`font-semibold ${heading}`}>Organisation accounts <span className={`text-xs font-normal ${muted}`}>({adminOrganizations.length})</span></h3>
            <div className="grid md:grid-cols-2 gap-2">
              {adminOrganizations.map(org => {
                const key = `organization:${org.id}`;
                return <div key={org.id} className={`rounded-xl border p-3 space-y-2 ${dark ? 'border-white/10' : 'border-[#eadfe1]'}`}>
                  <div className="flex items-start justify-between gap-2"><div><p className={`text-sm font-semibold ${heading}`}>{org.display_name}</p><p className={`text-xs mt-1 ${muted}`}>{org.legal_name} · {org.country_code || 'Country not supplied'}</p></div><span className={`text-[11px] rounded-full px-2 py-1 ${statusTone(org.account_status)}`}>{niceStatus(org.account_status)}</span></div>
                  {['active','suspended'].includes(org.account_status) && <><input className={field} value={accountReasons[key] || ''} onChange={e=>setAccountReasons(old=>({...old,[key]:e.target.value}))} placeholder="Reason for status change"/><button disabled={busy || !(accountReasons[key] || '').trim()} onClick={()=>setAccountStatus('organization',org.id,org.account_status==='suspended'?'active':'suspended')} className={`rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${org.account_status==='suspended'?'bg-emerald-700 text-white':'bg-red-50 text-red-700'}`}>{statusBusyKey===key ? 'Updating…' : org.account_status==='suspended'?'Reactivate organisation':'Suspend organisation'}</button></>}
                </div>;
              })}
            </div>
          </div>
          <div style={{display:adminSection==="audit" ? "block" : "none"}} className="border-t border-current/10 pt-4 space-y-3">
            <h3 className={`font-semibold ${heading}`}>Recent audit activity <span className={`text-xs font-normal ${muted}`}>(latest {adminAuditLogs.length})</span></h3>
            {adminAuditLogs.length === 0 && <p className={`text-sm ${muted}`}>No audit events recorded yet.</p>}
            <div className="space-y-2">
              {adminAuditLogs.map(event => <div key={event.id} className="flex flex-wrap items-start gap-2 text-xs border-b border-current/10 pb-2">
                <span className={`font-semibold ${heading}`}>{event.event_type.replaceAll('_',' ').replaceAll('.',' · ')}</span>
                <span className={muted}>{event.subject_type || 'Platform'}{event.subject_id ? ` · ${event.subject_id}` : ''}</span>
                <span className={`ml-auto ${muted}`}>{new Date(event.occurred_at).toLocaleString()}</span>
                {event.metadata && Object.keys(event.metadata).length > 0 && <details className="w-full mt-1"><summary className={`cursor-pointer ${muted}`}>View event details</summary><pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-black/[0.04] dark:bg-white/[0.05] p-3 text-[11px]">{JSON.stringify(event.metadata, null, 2)}</pre></details>}
              </div>)}
            </div>
          </div>
            </div>
          </div>
        </section>
      )}

      {!isAdmin && <section className={`rounded-2xl border p-4 md:p-5 ${panel}`}>
        <div className="grid lg:grid-cols-[230px_minmax(0,1fr)] gap-5">
          <aside className={`rounded-xl p-3 h-fit lg:sticky lg:top-5 ${dark ? 'bg-white/[0.04]' : 'bg-[#faf6f6]'}`}>
            <div className="flex items-center gap-2 px-2 pb-3 border-b border-current/10"><Package size={19} className="text-[#7A263A]"/><div><p className={`text-sm font-bold ${heading}`}>Developer workspace</p><p className={`text-[11px] ${muted}`}>Application publishing</p></div></div>
            <nav className="mt-3 space-y-1" aria-label="Developer sections">
              {[{id:'applications',label:'My applications',Icon:Package,count:applications.length},{id:'releases',label:'Releases',Icon:Rocket,count:releases.length},{id:'builds',label:'Build uploads',Icon:Upload,count:builds.length},{id:'profile',label:'Developer profile',Icon:UserRound},{id:'organisations',label:'Organisations',Icon:Building2,count:organizations.length},{id:'verification',label:'Identity verification',Icon:FileText}].filter(item => item.id !== 'organisations' || organizations.length > 0).map(item=><button key={item.id} onClick={()=>setDeveloperSection(item.id)} className={'w-full flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] font-medium '+(developerSection===item.id?'bg-[#7A263A] text-white':(dark?'text-slate-300 hover:bg-white/10':'text-[#59474d] hover:bg-[#f0e5e7]'))}><item.Icon size={16}/><span className="flex-1">{item.label}</span>{item.count!==undefined&&<span className="text-[11px] opacity-75">{item.count}</span>}</button>)}
            </nav>
          </aside>
          <div className="min-w-0 space-y-5">
            <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.1em] text-[#7A263A]">NexaPulse · Developer portal</p><h2 className={`text-xl font-bold mt-1 ${heading}`}>{({applications:'My applications',profile:'Developer profile',organisations:'Your organisations',verification:'Identity verification'})[developerSection]}</h2></div><span className={`text-xs rounded-full px-2.5 py-1 ${statusTone(developer?.account_status || 'pending')}`}>{niceStatus(developer?.account_status || 'invitation required')}</span></div>
      {!isAdmin && !developer && organizations.length === 0 && (
        <section className={`rounded-2xl border p-6 ${panel}`}><div className="flex items-center gap-3"><ShieldCheck className="text-[#7A263A]" size={24}/><h2 className={`text-lg font-bold ${heading}`}>Invitation required</h2></div><p className={`text-sm mt-2 leading-relaxed ${muted}`}>NexaStore developer access is invitation-only. Ask a NexaPulse administrator to send an invitation to {profile.email || 'your verified email address'}. Open the invitation link while signed in with that same email address.</p></section>
      )}

      {developer && (
        <section style={{display: !isAdmin && developerSection === 'profile' ? 'block' : 'none'}} className={`rounded-2xl border p-5 space-y-4 ${panel}`}>
          <div className="flex items-center gap-2"><UserRound size={19} className="text-[#7A263A]"/><h2 className={`text-lg font-bold ${heading}`}>Individual developer profile</h2><span className={`ml-auto text-xs rounded-full px-2.5 py-1 ${statusTone(developer.account_status)}`}>{niceStatus(developer.account_status)}</span></div>
          <div className="grid md:grid-cols-2 gap-3">
            <label className={`text-xs font-semibold ${muted}`}>Legal full name<input className={`${field} mt-1.5`} value={form.legal_full_name} onChange={e => setField('legal_full_name',e.target.value)} placeholder="Name as shown on identity document"/></label>
            <label className={`text-xs font-semibold ${muted}`}>Country code<input className={`${field} mt-1.5`} maxLength={2} value={form.country_code} onChange={e => setField('country_code',e.target.value.toUpperCase())} placeholder="e.g. US, GB, NG"/></label>
            <label className={`text-xs font-semibold ${muted}`}>Phone number (recommended)<input className={`${field} mt-1.5`} type="tel" value={form.phone_number} onChange={e => setField('phone_number',e.target.value)} placeholder="Include country code"/></label>
          </div>
          <div className="flex flex-wrap items-center gap-2"><button disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await saveDeveloperDetails();setNotice('Developer profile saved.');await load();}catch(e){setError(e.message)}finally{setBusy(false)}}} className="rounded-xl border px-4 py-2.5 text-sm font-semibold">Save profile details</button></div>
        </section>
      )}

      {developer && developer.account_status === 'active' && (
        <section style={{display: !isAdmin && developerSection === 'applications' ? 'block' : 'none'}} className={`rounded-2xl border p-5 space-y-4 ${panel}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2"><Package size={19} className="text-[#7A263A]"/><div><h2 className={`text-lg font-bold ${heading}`}>My Applications</h2><p className={`text-xs mt-0.5 ${muted}`}>Create and manage application drafts before submitting them to NexaPulse.</p></div></div>
            <button onClick={startNewApplication} className="inline-flex items-center gap-2 rounded-xl bg-[#7A263A] text-white px-4 py-2.5 text-sm font-semibold"><Plus size={16}/> New application</button>
          </div>
          {applicationFormOpen && <div className={`rounded-xl border p-4 space-y-3 ${dark ? 'border-white/10 bg-white/[0.025]' : 'border-[#eadfe1] bg-[#fdfafb]'}`}>
            <div className="flex items-center justify-between gap-3"><h3 className={`font-semibold ${heading}`}>{editingApplicationId ? 'Edit application draft' : 'Create application draft'}</h3><button type="button" onClick={() => {setApplicationFormOpen(false);setEditingApplicationId('');}} className={`rounded-lg p-1.5 ${muted}`} aria-label="Close application form"><X size={17}/></button></div>
            <div className="grid md:grid-cols-2 gap-3">
              <label className={`text-xs font-semibold ${muted}`}>Application name *<input className={`${field} mt-1.5`} maxLength={80} value={applicationForm.name} onChange={e=>setApplicationForm(o=>({...o,name:e.target.value}))} placeholder="e.g. Nova Editor"/></label>
              <label className={`text-xs font-semibold ${muted}`}>Category<select className={`${field} mt-1.5`} value={applicationForm.category} onChange={e=>setApplicationForm(o=>({...o,category:e.target.value}))}><option>Tools</option><option>Productivity</option><option>Development</option><option>Education</option><option>Design</option><option>Games</option><option>Multimedia</option><option>Utilities</option><option>Business</option></select></label>
              <label className={`text-xs font-semibold ${muted} md:col-span-2`}>Short tagline *<input className={`${field} mt-1.5`} maxLength={120} value={applicationForm.tagline} onChange={e=>setApplicationForm(o=>({...o,tagline:e.target.value}))} placeholder="A concise description of what the app does"/></label>
              <label className={`text-xs font-semibold ${muted} md:col-span-2`}>Description<textarea className={`${field} mt-1.5`} rows={4} maxLength={5000} value={applicationForm.description} onChange={e=>setApplicationForm(o=>({...o,description:e.target.value}))} placeholder="Describe the application, its main features and intended users."/></label>
              <label className={`text-xs font-semibold ${muted}`}>Website (optional)<input className={`${field} mt-1.5`} type="url" value={applicationForm.website_url} onChange={e=>setApplicationForm(o=>({...o,website_url:e.target.value}))} placeholder="https://example.com"/></label>
              <label className={`text-xs font-semibold ${muted}`}>Support email (optional)<input className={`${field} mt-1.5`} type="email" value={applicationForm.support_email} onChange={e=>setApplicationForm(o=>({...o,support_email:e.target.value}))} placeholder="support@example.com"/></label>
            </div>
            <div><p className={`text-xs font-semibold mb-2 ${muted}`}>Supported platforms *</p><div className="flex flex-wrap gap-2">{[{id:'windows',label:'Windows',Icon:Laptop},{id:'linux',label:'Linux',Icon:Package},{id:'android',label:'Android',Icon:Smartphone}].map(p=><button key={p.id} type="button" onClick={()=>toggleApplicationPlatform(p.id)} aria-pressed={applicationForm.platform_targets.includes(p.id)} className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium ${applicationForm.platform_targets.includes(p.id) ? 'border-[#7A263A] bg-[#F4E9EB] text-[#7A263A]' : `border-current/15 ${muted}`}`}><p.Icon size={15}/>{p.label}</button>)}</div></div>
            <div className="flex flex-wrap gap-2"><button disabled={busy || !applicationForm.name.trim() || !applicationForm.tagline.trim() || applicationForm.platform_targets.length===0} onClick={saveApplicationDraft} className="inline-flex items-center gap-2 rounded-xl bg-[#7A263A] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50">{busy?<RefreshCw size={15} className="animate-spin"/>:<Save size={15}/>} {busy?'Saving…':'Save draft'}</button><button type="button" disabled={busy} onClick={()=>{setApplicationFormOpen(false);setEditingApplicationId('');}} className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${muted}`}>Cancel</button></div>
            <p className={`text-xs ${muted}`}>Saving creates a private draft. It does not publish the application or make it visible in the storefront.</p>
          </div>}
          {applications.length === 0 && !applicationFormOpen && <div className={`rounded-xl border border-dashed p-8 text-center ${dark ? 'border-white/15' : 'border-[#eadfe1]'}`}><Package size={26} className={`mx-auto ${muted}`}/><p className={`font-semibold mt-2 ${heading}`}>No applications yet</p><p className={`text-sm mt-1 ${muted}`}>Create your first application draft to begin the publishing process.</p></div>}
          <div className="space-y-3">{applications.map(app=><div key={app.id} className={`rounded-xl border p-4 space-y-3 ${dark ? 'border-white/10' : 'border-[#eadfe1]'}`}>
            <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className={`font-semibold ${heading}`}>{app.name}</h3><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone(app.workflow_status)}`}>{niceStatus(app.workflow_status)}</span></div><p className={`text-sm mt-1 ${muted}`}>{app.tagline}</p><p className={`text-xs mt-2 ${muted}`}>{app.category} · Version {app.version || '1.0.0'} · {(app.platform_targets || []).map(x=>x.toUpperCase()).join(', ') || 'Platforms not set'}</p></div><span className={`text-[11px] ${muted}`}>Updated {new Date(app.updated_at || app.created_at).toLocaleDateString()}</span></div>
            {app.description && <p className={`text-sm whitespace-pre-wrap ${muted}`}>{app.description}</p>}
            <div className="flex flex-wrap gap-2">{app.workflow_status==='draft' && <><button onClick={()=>editApplication(app)} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold"><Pencil size={14}/> Edit draft</button><button disabled={busy} onClick={()=>submitApplication(app)} className="inline-flex items-center gap-2 rounded-lg bg-[#7A263A] text-white px-3 py-2 text-xs font-semibold disabled:opacity-50"><Send size={14}/> Submit for review</button></>}{app.workflow_status!=='draft' && <p className={`text-xs ${muted}`}>{app.workflow_status==='submitted' ? 'Submitted to NexaPulse. Awaiting review.' : 'This application is no longer editable from the draft form.'}</p>}</div>
          </div>)}</div>
          <p className={`text-xs ${muted}`}>Application drafts and submissions are linked to your verified individual developer account.</p>
        </section>
      )}

      {developer && developer.account_status === 'active' && ['releases','builds'].includes(developerSection) && (
        <section style={{display: !isAdmin && ['releases','builds'].includes(developerSection) ? 'block' : 'none'}} className={`rounded-2xl border p-5 space-y-4 ${panel}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div><h2 className={`text-lg font-bold ${heading}`}>{developerSection === 'releases' ? 'Release management' : 'Build uploads'}</h2><p className={`text-xs mt-1 ${muted}`}>{developerSection === 'releases' ? 'Create and manage versioned releases for your applications.' : 'Upload and manage platform packages attached to a draft release.'}</p></div>
            {developerSection === 'releases' && <button onClick={()=>setReleaseFormOpen(v=>!v)} disabled={!applications.length} className="inline-flex items-center gap-2 rounded-xl bg-[#7A263A] text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"><Plus size={15}/> New release</button>}
          </div>
          {!applications.length && <p className={`rounded-xl border border-dashed p-5 text-sm ${muted}`}>Create an application before creating releases.</p>}
          {applications.length > 0 && <div className="space-y-2"><label className={`block text-xs font-semibold ${muted}`}>Application</label><div className="relative"><button type="button" aria-expanded={applicationPickerOpen} onClick={()=>{setApplicationPickerOpen(v=>!v);setApplicationPickerSearch('');}} className={`w-full flex items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition-all hover:border-[#7A263A] hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-[#7A263A]/20 ${dark?'bg-[#111827] border-white/10':'bg-white border-[#e5dadd]'}`}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#F4E9EB] text-[#7A263A]"><Package size={19}/></span><span className="min-w-0 flex-1"><span className={`block text-sm font-semibold ${heading}`}>{(applications.find(a=>a.id===(releaseAppId||applications[0].id))||applications[0]).name}</span><span className={`mt-0.5 block text-xs ${muted}`}>Choose the application for this {developerSection==='builds'?'upload':'release'}</span></span><ChevronDown size={18} className={`${muted} transition-transform ${applicationPickerOpen?'rotate-180':''}`}/></button>{applicationPickerOpen&&<div className={`absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border shadow-xl ${dark?'bg-[#171d2a] border-white/10':'bg-white border-[#e5dadd]'}`}><div className="p-3 border-b border-black/5 dark:border-white/10"><div className="flex items-center gap-2 rounded-xl border px-3"><Search size={15}/><input autoFocus value={applicationPickerSearch} onChange={e=>setApplicationPickerSearch(e.target.value)} placeholder="Find an application…" className={`w-full bg-transparent py-2.5 text-sm outline-none ${heading}`}/></div></div><div className="max-h-60 overflow-y-auto p-2">{applications.filter(a=>a.name.toLowerCase().includes(applicationPickerSearch.toLowerCase())).map(app=><button type="button" key={app.id} onClick={()=>{setReleaseAppId(app.id);setApplicationPickerOpen(false);}} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-[#F4E9EB] dark:hover:bg-white/5 ${app.id===(releaseAppId||applications[0].id)?'bg-[#F4E9EB]/70 dark:bg-white/5':''}`}><Package size={17}/><span className={`flex-1 text-sm font-semibold ${heading}`}>{app.name}</span>{app.id===(releaseAppId||applications[0].id)&&<Check size={17} className="text-[#7A263A]"/>}</button>)}</div></div>}</div></div>}
          {developerSection === 'releases' ? <>
          {releaseFormOpen && <div className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${dark?'border-white/10 bg-white/[0.025]':'border-[#eadfe1] bg-[#fdfafb]'}`}>
            <div><h3 className={`font-semibold ${heading}`}>Create release</h3><p className={`mt-1 text-xs ${muted}`}>The application version and release version serve different purposes.</p></div>
            {(() => { const app=applications.find(a=>a.id===releaseAppId)||applications[0]; return <div className="grid gap-3 sm:grid-cols-2">
              <div className={`rounded-xl border p-3 ${dark?'border-white/10 bg-white/[0.025]':'border-[#eadfe1] bg-white'}`}><p className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}>Current application version</p><p className={`mt-1 text-lg font-bold ${heading}`}>{app?.version||'Not set'}</p></div>
              <div className={`rounded-xl border p-3 ${dark?'border-white/10 bg-white/[0.025]':'border-[#eadfe1] bg-white'}`}><p className={`text-[11px] font-semibold uppercase tracking-wide ${muted}`}>Release status</p><p className="mt-1 flex items-center gap-2 text-lg font-bold text-amber-700"><span className="h-2 w-2 rounded-full bg-amber-500"/>Draft</p><p className={`mt-1 text-[11px] ${muted}`}>Managed automatically by NexaStore</p></div>
            </div>; })()}
            <label className={`block text-xs font-semibold ${muted}`}>Release version *<input className={`${field} mt-1.5`} value={releaseForm.version} onChange={e=>setReleaseForm(o=>({...o,version:e.target.value}))} placeholder="1.0.1" maxLength={64}/><span className={`mt-1 block text-[11px] font-normal ${muted}`}>Example: 1.0.1</span></label>
            <label className={`block text-xs font-semibold ${muted}`}>Release channel<select className={`${field} mt-1.5 cursor-pointer`} value={releaseForm.release_channel} onChange={e=>setReleaseForm(o=>({...o,release_channel:e.target.value}))}><option value="internal">Internal testing · Private</option><option value="beta">Public beta · Requires NexaPulse approval</option><option value="stable">Stable · Requires NexaPulse approval</option></select></label>
            <label className={`block text-xs font-semibold ${muted}`}>Release notes<textarea className={`${field} mt-1.5`} rows={4} maxLength={10000} value={releaseForm.release_notes} onChange={e=>setReleaseForm(o=>({...o,release_notes:e.target.value}))} placeholder="Describe changes, fixes and known issues."/></label>
            <div className="flex flex-wrap gap-2"><button disabled={releaseBusy || !releaseForm.version.trim()} onClick={createRelease} className="rounded-xl bg-[#7A263A] text-white px-4 py-2.5 text-sm font-semibold">{releaseBusy?'Creating…':'Create release'}</button><button onClick={()=>setReleaseFormOpen(false)} disabled={releaseBusy} className="rounded-xl border px-4 py-2.5 text-sm">Cancel</button></div>
          </div>}
          <div className="space-y-3">
            {releases.filter(r=>r.app_id===(releaseAppId || applications[0]?.id)).map(release=>{
              const releaseBuilds=builds.filter(b=>b.release_id===release.id);
              return <div key={release.id} className={`rounded-xl border p-4 space-y-3 ${dark?'border-white/10':'border-[#eadfe1]'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className={`font-semibold ${heading}`}>Version {release.version}</h3><p className={`text-xs mt-1 ${muted}`}>{new Date(release.created_at).toLocaleString()}</p></div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-[#F4E9EB] px-2.5 py-1 text-[11px] font-semibold text-[#7A263A]">{release.release_channel==='internal'?'Internal testing':release.release_channel==='beta'?'Public beta':'Stable'}</span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone(release.status)}`}>{niceStatus(release.status)}</span></div></div>
                {release.release_notes && <p className={`text-sm whitespace-pre-wrap ${muted}`}>{release.release_notes}</p>}
                <div className="space-y-2">{releaseBuilds.map(build=><div key={build.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] p-3 text-xs"><Package size={15}/><span className={`font-semibold ${heading}`}>{build.original_filename}</span><span className={muted}>{build.platform.toUpperCase()} · {build.package_format.toUpperCase()} · {(build.size_bytes/1048576).toFixed(1)} MB</span><span className={`ml-auto ${muted}`}>{niceStatus(build.processing_status)}</span></div>)}</div>
                <p className={`text-[11px] ${muted}`}>SHA-256 checksums are recorded. New uploads remain private and await package validation; upload does not publish the application.</p>
              </div>;
            })}
            {releases.filter(r=>r.app_id===(releaseAppId || applications[0]?.id)).length===0 && applications.length>0 && <p className={`rounded-xl border border-dashed p-6 text-center text-sm ${muted}`}>No releases yet. Create a version to begin.</p>}
          </div>
          </> : <div className="space-y-3">
            {(() => {
              const draftReleases = releases.filter(r => r.app_id === (releaseAppId || applications[0]?.id) && r.status === 'draft');
              const selectedReleaseId = draftReleases.some(r => r.id === buildUploadReleaseId) ? buildUploadReleaseId : (draftReleases[0]?.id || '');
              const selectedRelease = draftReleases.find(r => r.id === selectedReleaseId);
              return <div className={`rounded-2xl border p-4 space-y-3 ${dark?'border-white/10 bg-white/[0.025]':'border-[#eadfe1] bg-[#fdfafb]'}`}>
                <div><h3 className={`font-semibold ${heading}`}>Upload a build</h3><p className={`mt-1 text-xs ${muted}`}>Choose a draft release, then attach its platform package.</p></div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select className={`${field} sm:flex-1`} value={selectedReleaseId} onChange={e=>setBuildUploadReleaseId(e.target.value)} disabled={!draftReleases.length}>
                    {draftReleases.length ? draftReleases.map(r=><option key={r.id} value={r.id}>Version {r.version} · {r.release_channel==='internal'?'Internal':r.release_channel==='beta'?'Beta':'Stable'}</option>) : <option value="">No draft releases available</option>}
                  </select>
                  <button type="button" onClick={()=>selectedRelease && openBuildUpload(selectedRelease)} disabled={!selectedRelease || buildBusy} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#7A263A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Upload size={15}/>Upload build</button>
                </div>
                {!draftReleases.length && <p className={`text-xs ${muted}`}>Create a draft release in Release management before uploading a package.</p>}
              </div>;
            })()}
            <div><h3 className={`font-semibold ${heading}`}>Uploaded packages</h3><p className={`mt-1 text-xs ${muted}`}>Build files attached to your application releases, with their processing state and integrity details.</p></div>
            {builds.filter(b => b.app_id === (releaseAppId || applications[0]?.id)).length === 0
              ? <p className={`rounded-xl border border-dashed p-6 text-center text-sm ${muted}`}>No build packages uploaded for this application yet.</p>
              : builds.filter(b => b.app_id === (releaseAppId || applications[0]?.id)).map(build => {
                const release = releases.find(r => r.id === build.release_id);
                return <div key={build.id} className={`rounded-xl border p-4 space-y-2 ${dark?'border-white/10':'border-[#eadfe1]'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><p className={`truncate text-sm font-semibold ${heading}`}>{build.original_filename}</p><p className={`mt-1 text-xs ${muted}`}>Release {release?.version || 'Unknown'} · {build.platform?.toUpperCase()} · {build.package_format?.toUpperCase()}</p></div><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone(build.processing_status)}`}>{niceStatus(build.processing_status)}</span></div>
                  <div className={`flex flex-wrap gap-x-4 gap-y-1 text-xs ${muted}`}><span>{(build.size_bytes/1048576).toFixed(2)} MB</span><span>{build.architecture || 'universal'}</span><span>{build.created_at ? new Date(build.created_at).toLocaleString() : ''}</span></div>
                  <p className={`break-all text-[11px] ${muted}`}>SHA-256: {build.sha256 || 'Not recorded'}</p>
                  {build.processing_status === 'pending_validation' && <button type="button" onClick={() => validateBuild(build)} disabled={validatingBuildId === build.id} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold hover:border-[#7A263A] disabled:opacity-50"><ShieldCheck size={14}/>{validatingBuildId === build.id ? 'Validating package…' : 'Validate package'}</button>}
                  {build.validation_report?.errors?.length > 0 && <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"><p className="font-semibold">Validation findings</p><ul className="mt-1 list-disc pl-4">{build.validation_report.errors.map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  {build.validation_report?.passed === true && <p className="text-xs text-emerald-700">Package structure and recorded checksum passed validation.</p>}
                  {build.processing_status === 'validated' && !build.processing_report?.metadata_extraction?.completed_at && <button type="button" onClick={() => processBuild(build)} disabled={processingBuildId === build.id} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold hover:border-[#7A263A] disabled:opacity-50"><FileText size={14}/>{processingBuildId === build.id ? 'Processing package…' : 'Extract package metadata'}</button>}
                  {build.processing_report?.metadata_extraction?.completed_at && <div className="rounded-lg border border-[#eadfe1] p-3 text-xs space-y-2"><p className="font-semibold">Package metadata extracted</p><pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words text-[11px]">{JSON.stringify(build.processing_report.metadata_extraction.metadata, null, 2)}</pre><p className="text-amber-700">Security scan not configured. This package remains private and cannot be published until a malware-scanning engine is connected and the scan passes.</p></div>}
                </div>;
              })}
          </div>}

        </section>
      )}

      {uploadRelease && developerSection === 'builds' && (() => { const app=applications.find(a=>a.id===uploadRelease.app_id); return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="build-upload-title"><div className={`max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border p-5 shadow-2xl ${dark?'bg-[#111827] border-white/10':'bg-white border-[#eadfe1]'}`}><div className="flex items-start justify-between gap-3"><div><h2 id="build-upload-title" className={`text-lg font-bold ${heading}`}>Upload application build</h2><p className={`mt-1 text-xs ${muted}`}>Confirm the application identity and select its package.</p></div><button type="button" onClick={closeBuildUpload} disabled={buildBusy||uploadSavingIdentity} className="rounded-lg p-2 hover:bg-black/5" aria-label="Close upload"><X size={18}/></button></div>
<div className={`mt-5 rounded-2xl border p-4 ${dark?'border-white/10 bg-white/[0.03]':'border-[#eadfe1] bg-[#fdfafb]'}`}><div className="flex items-center gap-3"><div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl border bg-white grid place-items-center">{uploadAppIconPreview?<img src={uploadAppIconPreview} alt="Application icon preview" className="h-full w-full object-cover"/>:<Package size={28} className="text-[#7A263A]"/>}</div><div className="min-w-0 flex-1"><p className={`font-semibold ${heading}`}>{app?.name || 'Application'}</p><p className={`mt-1 text-xs ${muted}`}>Release {uploadRelease.version} · {uploadRelease.release_channel==='internal'?'Internal testing':uploadRelease.release_channel==='beta'?'Public beta':'Stable'}</p><p className={`text-xs ${muted}`}>Application status: {niceStatus(app?.workflow_status || 'draft')}</p></div></div>
<div className="mt-4 grid gap-3 sm:grid-cols-2"><label className={`text-xs font-semibold ${muted}`}>Application name<input className={`${field} mt-1.5`} value={uploadAppName} maxLength={80} onChange={e=>setUploadAppName(e.target.value)} disabled={app?.workflow_status!=='draft'}/>{app?.workflow_status!=='draft'&&<span className="mt-1 block font-normal">Name locked after application submission.</span>}</label><div><label className={`text-xs font-semibold ${muted}`}>Application icon</label><label className="mt-1.5 flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-semibold hover:border-[#7A263A]"><Pencil size={15}/>Choose icon<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>5*1024*1024){setError('Choose a PNG, JPEG or WebP icon under 5 MB.');return;}setUploadAppIcon(f);setUploadAppIconPreview(URL.createObjectURL(f));}}/></label><p className={`mt-1 text-[11px] ${muted}`}>PNG, JPEG or WebP · Maximum 5 MB</p></div></div><div className="mt-3 flex flex-wrap items-center gap-2"><button type="button" onClick={saveUploadApplicationIdentity} disabled={uploadSavingIdentity||!uploadAppName.trim()||(!uploadAppIcon&&uploadAppName.trim()===app?.name)} className="rounded-lg border px-3 py-2 text-xs font-semibold disabled:opacity-50">{uploadSavingIdentity?'Saving…':'Save identity changes'}</button><span className={`text-[11px] ${muted}`}>Changes apply to the application record.</span></div></div>
<div className="mt-5 space-y-3"><div><h3 className={`font-semibold ${heading}`}>Package file</h3><p className={`mt-1 text-xs ${muted}`}>Supported: EXE, MSI, MSIX, DEB, RPM, AppImage, APK and AAB.</p></div><label className={`flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed p-5 text-center ${dark?'border-white/20 hover:bg-white/5':'border-[#cdbbc0] hover:bg-[#fdfafb]'}`}><Upload size={25} className="text-[#7A263A]"/><span className={`text-sm font-semibold ${heading}`}>{uploadFile?'Choose a different file':'Browse files'}</span><span className={`text-xs ${muted}`}>Select a package for this release</span><input type="file" className="hidden" accept=".exe,.msi,.msix,.deb,.rpm,.AppImage,.appimage,.apk,.aab" onChange={e=>{setUploadFile(e.target.files?.[0]||null);e.target.value='';}}/></label>{uploadFile&&<div className={`flex items-center gap-3 rounded-xl border p-3 ${dark?'border-white/10':'border-[#eadfe1]'}`}><Package size={20} className="text-[#7A263A]"/><div className="min-w-0 flex-1"><p className={`truncate text-sm font-semibold ${heading}`}>{uploadFile.name}</p><p className={`text-xs ${muted}`}>{(uploadFile.size/1048576).toFixed(2)} MB · {(uploadFile.name.split('.').pop()||'').toUpperCase()}</p></div><button type="button" onClick={()=>setUploadFile(null)} className="rounded-lg p-2 hover:bg-black/5" aria-label="Remove selected file"><X size={16}/></button></div>}</div>
<div className="mt-4 space-y-2">{error && <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800 flex gap-2"><AlertCircle size={16} className="shrink-0 mt-0.5"/><span>{error}</span></div>}{notice && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">{notice}</div>}</div><div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-current/10 pt-4"><button type="button" onClick={closeBuildUpload} disabled={buildBusy||uploadSavingIdentity} className="rounded-xl border px-4 py-2.5 text-sm font-semibold">Cancel</button><button type="button" disabled={!uploadFile||buildBusy||uploadSavingIdentity} onClick={async()=>{try{await uploadBuild(uploadFile,uploadRelease);setUploadRelease(null);setUploadFile(null);setUploadAppIcon(null);setUploadAppIconPreview('');}catch(e){setError(e.message||'Build upload failed.');}}} className="inline-flex items-center gap-2 rounded-xl bg-[#7A263A] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{buildBusy?<><RefreshCw size={15} className="animate-spin"/>Uploading…</>:<><Upload size={15}/>Upload build</>}</button></div></div></div>; })()}

      {organizations.length > 0 && canManageActiveOrganization && (
        <section style={{display: !isAdmin && developerSection === 'organisations' ? 'block' : 'none'}} className={`rounded-2xl border p-5 space-y-4 ${panel}`}>
          <div className="flex items-center gap-2"><Building2 size={19} className="text-[#7A263A]"/><h2 className={`text-lg font-bold ${heading}`}>Your organisations</h2></div>
          <select className={field} value={activeOrganization?.id || ''} onChange={e => {setOrganizationId(e.target.value);const org=organizations.find(o=>o.id===e.target.value);if(org)setOrgForm({legal_name:org.legal_name||'',country_code:org.country_code||'',registration_status:org.registration_status||'registered',registration_number:org.registration_number||'',registered_address:org.registered_address||''});}}>
            {organizations.map(o=><option key={o.id} value={o.id}>{o.display_name} · {o.legal_name}</option>)}
          </select>
          {activeOrganization && <>
            <div className="grid md:grid-cols-2 gap-3">
              <label className={`text-xs font-semibold ${muted}`}>Legal organisation name<input className={`${field} mt-1.5`} value={orgForm.legal_name || activeOrganization.legal_name || ''} onChange={e=>setOrgField('legal_name',e.target.value)}/></label>
              <label className={`text-xs font-semibold ${muted}`}>Country code<input className={`${field} mt-1.5`} maxLength={2} value={orgForm.country_code || activeOrganization.country_code || ''} onChange={e=>setOrgField('country_code',e.target.value.toUpperCase())}/></label>
              <label className={`text-xs font-semibold ${muted}`}>Registration status<select className={`${field} mt-1.5`} value={orgForm.registration_status || activeOrganization.registration_status || 'registered'} onChange={e=>setOrgField('registration_status',e.target.value)}><option value="registered">Registered organisation</option><option value="unregistered">Unregistered studio / business</option></select></label>
              {orgForm.registration_status === 'registered' && <>
                <label className={`text-xs font-semibold ${muted}`}>Registration number<input className={`${field} mt-1.5`} value={orgForm.registration_number} onChange={e=>setOrgField('registration_number',e.target.value)}/></label>
                <label className={`text-xs font-semibold ${muted} md:col-span-2`}>Registered business address<input className={`${field} mt-1.5`} value={orgForm.registered_address} onChange={e=>setOrgField('registered_address',e.target.value)}/></label>
              </>}
            </div>
            <button disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await saveOrganizationDetails();setNotice('Organisation details saved.');await load();}catch(e){setError(e.message)}finally{setBusy(false)}}} className="rounded-xl border px-4 py-2.5 text-sm font-semibold">Save organisation details</button>
          </>}
        </section>
      )}

      {(developer || organizations.length > 0) && (
        <section style={{display: !isAdmin && developerSection === 'verification' ? 'block' : 'none'}} className={`rounded-2xl border p-5 space-y-4 ${panel}`}>
          <div className="flex flex-wrap items-center gap-3"><div className="flex items-center gap-2"><FileText size={19} className="text-[#7A263A]"/><h2 className={`text-lg font-bold ${heading}`}>Identity verification</h2></div><span className={`text-xs px-2.5 py-1 rounded-full ${statusTone(currentVerification?.verification_status)}`}>{niceStatus(currentVerification?.verification_status || 'not_started')}</span></div>
          <div className="flex flex-wrap gap-2"><button onClick={()=>setSubject('individual')} className={`rounded-full px-4 py-2 text-sm font-semibold ${subject==='individual'?'bg-[#7A263A] text-white':'bg-[#F4E9EB] text-[#7A263A]'}`}>Individual</button>{organizations.length>0&&<button onClick={()=>{setSubject('organization');if(!organizationId)setOrganizationId(organizations[0].id);}} className={`rounded-full px-4 py-2 text-sm font-semibold ${subject==='organization'?'bg-[#7A263A] text-white':'bg-[#F4E9EB] text-[#7A263A]'}`}>Organisation</button>}</div>
          {subject==='organization' && (!activeOrganization || !canManageActiveOrganization) && <p className={`text-sm ${muted}`}>Only an active organisation owner or manager can submit verification. Your organisation administrator can complete this step.</p>}
          {subject==='individual' && developer && <EvidenceUpload field={field} muted={muted} files={files} setFiles={setFiles} existing={currentEvidence} disabled={!canEditEvidence || busy} items={[{type:'individual_identity',label:'Government-issued identity document',required:true},{type:'address_proof',label:'Proof of address (optional)',required:false}]}/>}
          {subject==='organization' && activeOrganization && canManageActiveOrganization && <div className="grid md:grid-cols-2 gap-3"><label className={`text-xs font-semibold ${muted}`}>Representative legal full name<input className={`${field} mt-1.5`} value={representative.representative_full_name} onChange={e=>setRepresentative(o=>({...o,representative_full_name:e.target.value}))} placeholder="Name as shown on identity document"/></label><label className={`text-xs font-semibold ${muted}`}>Representative position / role<input className={`${field} mt-1.5`} value={representative.representative_title} onChange={e=>setRepresentative(o=>({...o,representative_title:e.target.value}))} placeholder="e.g. Director, Founder, Authorised Representative"/></label></div>}
          {subject==='organization' && activeOrganization && canManageActiveOrganization && <EvidenceUpload field={field} muted={muted} files={files} setFiles={setFiles} existing={currentEvidence} disabled={!canEditEvidence || busy} items={[...(activeOrganization.registration_status==='registered'?[{type:'organisation_registration',label:'Certificate of incorporation or equivalent',required:true}]:[]),{type:'representative_identity',label:'Representative government-issued ID',required:true},{type:'authority_proof',label:'Proof of authority to represent the organisation',required:true},{type:'address_proof',label:'Additional proof of registered address (optional)',required:false}]}/>}
          {currentVerification && <p className={`text-xs ${muted}`}>Request created {new Date(currentVerification.created_at).toLocaleDateString()}. Existing evidence remains private and is visible only to the relevant organisation managers and NexaPulse reviewers.</p>}
          {canEditEvidence && (subject==='individual'?!!developer:!!activeOrganization && canManageActiveOrganization) && <button disabled={busy} onClick={submitVerification} className="inline-flex items-center gap-2 rounded-xl bg-[#7A263A] text-white px-5 py-3 text-sm font-semibold disabled:opacity-50"><Upload size={16}/>{busy?'Submitting…':'Submit for verification'}</button>}
          {!canEditEvidence && currentVerification && <p className={`text-sm ${muted}`}>This request is {niceStatus(currentVerification.verification_status).toLowerCase()}. You can submit additional evidence if NexaPulse requests it.</p>}
        </section>
      )}
          </div>
        </div>
      </section>}

      {isAdmin && <section className={`rounded-2xl border p-5 ${panel}`}><h3 className={`font-semibold ${heading}`}>Platform status</h3><p className={`text-sm mt-1 ${muted}`}>{adminOrganizations.length} organisation records · {adminQueue.length} verification requests awaiting action.</p><p className={`text-xs mt-2 ${muted}`}>Invitation links are single-use and expire after seven days. Send them only to the intended email address.</p></section>}
    </div>
  );
}

function EvidenceUpload({ items, files, setFiles, existing, disabled, field, muted }) {
  return <div className="space-y-3">{items.map(item=>{
    const saved=(existing||[]).filter(e=>e.evidence_type===item.type);
    const file=files[item.type];
    return <div key={item.type} className="rounded-xl border border-current/10 p-3 space-y-2">
      <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{item.label} {item.required&&<span className="text-[#7A263A]">*</span>}</p><p className={`text-xs mt-0.5 ${muted}`}>PDF, JPEG, PNG or WebP · maximum 10 MB</p></div>{saved.length>0&&<span className="text-[11px] text-emerald-700 bg-emerald-50 rounded-full px-2 py-1">{saved.length} uploaded</span>}</div>
      {saved.map(doc=><p key={doc.id} className={`text-xs ${muted}`}>Stored securely: {doc.original_filename}</p>)}
      {!disabled&&<div className="flex items-center gap-2"><input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" onChange={e=>setFiles(old=>({...old,[item.type]:e.target.files?.[0]||null}))} className="block w-full text-xs"/>{file&&<button type="button" onClick={()=>setFiles(old=>({...old,[item.type]:null}))} aria-label="Remove selected file"><X size={16}/></button>}</div>}
      {file&&<p className="text-xs text-[#7A263A]">Selected: {file.name}</p>}
    </div>;
  })}</div>;
}
